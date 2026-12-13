import crypto from 'node:crypto';
import siteSettings from './settings.json' with { type: 'json' };
import menuCatalog from './catalog.json' with { type: 'json' };
import { transaction } from './database.mjs';
export const settings = siteSettings;
const catalog = menuCatalog;
const now = () => new Date().toISOString();
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const secret = () => crypto.randomBytes(32).toString('base64url');
const uid = () => crypto.randomUUID();
const publicMember = member => ({ id: member.id, points: Number(member.points), joined: member.created_at });
class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new ApiError(status, message); };
const clean = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cookies = request => Object.fromEntries((request.headers.get('cookie') || '').split(';').map(part => part.trim().split('=')));
const cookie = (request, name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
const transitions = { requested: ['accepted', 'cancelled'], accepted: ['preparing', 'cancelled'], preparing: ['ready', 'out_for_delivery', 'cancelled'], ready: ['completed', 'cancelled'], out_for_delivery: ['completed', 'cancelled'], completed: [], cancelled: [] };

async function body(request) {
  if (!request.headers.get('content-type')?.includes('application/json')) fail(415, 'Send JSON data.');
  const text = await request.text();
  if (text.length > 32000) fail(413, 'The request is too large.');
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Send a JSON object.');
    return value;
  } catch (error) {
    if (error.status) throw error;
    fail(400, 'The request could not be read.');
  }
}
async function limit(tx, key, maximum, milliseconds) {
  const timestamp = now();
  const expires = new Date(Date.now() + milliseconds).toISOString();
  const rows = await tx.query(`
    INSERT INTO rate_limits(key,attempts,expires_at) VALUES($1,1,$2)
    ON CONFLICT(key) DO UPDATE SET
      attempts=CASE WHEN rate_limits.expires_at<=$3 THEN 1 ELSE rate_limits.attempts+1 END,
      expires_at=CASE WHEN rate_limits.expires_at<=$3 THEN $2 ELSE rate_limits.expires_at END
    RETURNING attempts
  `, [key, expires, timestamp]);
  return rows[0].attempts <= maximum;
}

async function getMember(tx, request, required = true, lock = false) {
  const token = cookies(request).vz_member || '';
  const row = token ? (await tx.query('SELECT * FROM members WHERE secret_hash=$1' + (lock ? tx.lock : ''), [hash(token)]))[0] : null;
  if (!row && required) fail(401, 'Your rewards card has expired on this device. Restore it with your access code or create a new card.');
  return row;
}
async function staff(tx, request) {
  const token = cookies(request).vz_staff || '';
  const session = token && (await tx.query('SELECT * FROM staff_sessions WHERE secret_hash=$1 AND expires_at>$2 AND credential_hash=$3', [hash(token), now(), hash(process.env.STAFF_PASSWORD || '')]))[0];
  if (!session) fail(401, 'Please sign in to the staff dashboard.');
}
async function menu(tx) {
  const overrides = new Map((await tx.query('SELECT * FROM menu_state')).map(row => [row.item_id, row]));
  return { ...catalog, items: catalog.items.map(item => {
    const state = overrides.get(item.id);
    return { ...item, price: state ? state.price : item.price, available: state ? Boolean(state.available) : true };
  }) };
}
async function quote(tx, data, member) {
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 50) fail(400, 'Choose between 1 and 50 menu items.');
  const current = new Map((await menu(tx)).items.map(item => [item.id, item]));
  const unique = new Set();
  let subtotal = 0;
  const items = data.items.map(row => {
    if (!row || typeof row !== 'object') fail(400, 'Review the menu items.');
    const item = current.get(row.id);
    if (!item || !item.available || item.price == null) fail(409, 'An item is unavailable or needs a confirmed price. Review your order.');
    if (unique.has(row.id) || !integer(row.quantity, 1, 99)) fail(400, 'Review the item quantities.');
    unique.add(row.id);
    subtotal += item.price * row.quantity;
    return { id: item.id, name: item.name, quantity: row.quantity, price: item.price };
  }).sort((a, b) => a.id.localeCompare(b.id));
  if (!['pickup', 'delivery'].includes(data.fulfillment)) fail(400, 'Choose pickup or delivery.');
  if (data.fulfillment === 'delivery' && (!settings.delivery.enabled || subtotal < settings.delivery.minimumPaise)) fail(400, 'This order does not meet the delivery requirements.');
  const rewards = data.rewards ?? 0;
  const maximum = Math.min(Math.floor(Number(member.points) / 100), Math.floor(subtotal / 5000));
  if (!integer(rewards, 0, maximum)) fail(409, 'Your available rewards have changed. Review your order.');
  const discount = rewards * 5000;
  let deliveryFee = data.fulfillment === 'pickup' ? 0 : settings.delivery.feePaise;
  if (data.fulfillment === 'delivery' && settings.delivery.freeAbovePaise != null && subtotal >= settings.delivery.freeAbovePaise) deliveryFee = 0;
  return { items, subtotal, discount, deliveryFee, total: deliveryFee == null ? null : subtotal - discount + deliveryFee, redeemedPoints: rewards * 100, estimatedPoints: Math.floor((subtotal - discount) / settings.loyalty.paisePerPoint) };
}
async function orderView(tx, order, privateDetails = true) {
  const items = await tx.query('SELECT item_id AS id,name,quantity,price FROM order_items WHERE order_id=$1', [order.id]);
  const value = { ...order, requestKey: order.request_key, items, total: order.delivery_fee == null ? null : order.subtotal - order.discount + order.delivery_fee };
  for (const key of ['subtotal','discount','delivery_fee','redeemed_points','earned_points','version','paid']) if (value[key] != null) value[key] = Number(value[key]);
  delete value.fingerprint;
  delete value.request_key;
  delete value.payment_signature;
  if (!privateDetails) { delete value.address; delete value.phone; }
  return value;
}

async function razorpayRequest(path, method = 'GET', payload) {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key || !secret) fail(503, 'Secure online payment is not configured yet. Please contact the restaurant.');
  const headers = {
    Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
    Accept: 'application/json'
  };
  if (payload) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch('https://api.razorpay.com/v1/' + path, {
      method, headers, ...(payload ? { body: JSON.stringify(payload) } : {})
    });
  } catch {
    fail(502, 'The payment service could not be reached. Please try again.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Razorpay API error', response.status, result.error?.code || 'unknown');
    fail(502, 'Razorpay could not process this request. Please retry or contact the restaurant.');
  }
  return result;
}

async function ledger(tx, member, order, kind, points) {
  await tx.query('INSERT INTO loyalty_ledger(id,member_id,order_id,kind,points,created_at) VALUES($1,$2,$3,$4,$5,$6)', [uid(), member, order, kind, points, now()]);
  await tx.query('UPDATE members SET points=points+$2 WHERE id=$1', [member, points]);
}

export async function handle(request, context = {}) {
  const requestId = uid();
  const responseHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Request-Id': requestId };
  try {
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/.netlify\/functions\/api/, '/api');
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const origin = request.headers.get('origin');
      if (origin && origin !== url.origin) fail(403, 'Open this form from the restaurant website.');
    }
    const ip = hash(context.ip || request.headers.get('x-nf-client-connection-ip') || 'local');
    if (route === '/api/catalog' && request.method === 'GET') {
      if (process.env.VERCEL && !process.env.DATABASE_URL) {
        return Response.json({ ...catalog, settings }, { headers: { ...responseHeaders, 'Cache-Control': 'public, max-age=15' } });
      }
      const data = await transaction(async tx => ({ ...(await menu(tx)), settings }));
      return Response.json(data, { headers: { ...responseHeaders, 'Cache-Control': 'public, max-age=15' } });
    }
    if (route === '/api/status' && request.method === 'GET') {
      const databaseConfigured = Boolean(process.env.DATABASE_URL);
      if (databaseConfigured) await transaction(tx => tx.query('SELECT 1'));
      return Response.json({ ready: databaseConfigured && Boolean(process.env.STAFF_PASSWORD?.length >= 12), databaseConfigured, staffConfigured: Boolean(process.env.STAFF_PASSWORD?.length >= 12), paymentConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) }, { headers: responseHeaders });
    }
    if (process.env.VERCEL && !process.env.DATABASE_URL) fail(503, 'The restaurant order database is not connected yet. Please try again later.');
    if (route === '/api/member' && request.method === 'GET') {
      const result = await transaction(async tx => {
        const member = await getMember(tx, request, false);
        if (!member) return { member: null, orders: [], ledger: [] };
        const rows = await tx.query('SELECT * FROM orders WHERE member_id=$1 ORDER BY created_at DESC LIMIT 30', [member.id]);
        const entries = await tx.query('SELECT kind,points,created_at FROM loyalty_ledger WHERE member_id=$1 ORDER BY created_at DESC LIMIT 30', [member.id]);
        return { member: publicMember(member), orders: await Promise.all(rows.map(order => orderView(tx, order))), ledger: entries };
      });
      return Response.json(result, { headers: responseHeaders });
    }
    if (route === '/api/member' && request.method === 'POST') {
      const allowed = await transaction(tx => limit(tx, 'join:' + ip, 300, 900000));
      if (!allowed) fail(429, 'Please wait before creating another rewards card.');
      let token = cookies(request).vz_member;
      const member = await transaction(async tx => {
        const existing = await getMember(tx, request, false);
        if (existing) return existing;
        token = secret();
        const record = { id: uid(), secret_hash: hash(token), points: 0, created_at: now() };
        await tx.query('INSERT INTO members(id,secret_hash,points,created_at) VALUES($1,$2,0,$3)', [record.id, record.secret_hash, record.created_at]);
        return record;
      });
      return Response.json({ member: publicMember(member) }, { headers: { ...responseHeaders, 'Set-Cookie': cookie(request, 'vz_member', token, 31536000) } });
    }
    if (route === '/api/member/pass' && request.method === 'GET') {
      await transaction(tx => getMember(tx, request));
      return Response.json({ accessCode: cookies(request).vz_member }, { headers: responseHeaders });
    }
    if (route === '/api/member/restore' && request.method === 'POST') {
      const allowed = await transaction(tx => limit(tx, 'restore:' + ip, 10, 900000));
      if (!allowed) fail(429, 'Please wait before trying another access code.');
      const data = await body(request);
      const token = clean(data.accessCode, 100);
      const member = await transaction(async tx => (await tx.query('SELECT * FROM members WHERE secret_hash=$1', [hash(token)]))[0]);
      if (!member) fail(400, 'That access code could not be found.');
      return Response.json({ member: publicMember(member) }, { headers: { ...responseHeaders, 'Set-Cookie': cookie(request, 'vz_member', token, 31536000) } });
    }
    if (route === '/api/quote' && request.method === 'POST') {
      const data = await body(request);
      return Response.json(await transaction(async tx => quote(tx, data, await getMember(tx, request))), { headers: responseHeaders });
    }
    if (route === '/api/orders' && request.method === 'POST') {
      if (!process.env.STAFF_PASSWORD || process.env.STAFF_PASSWORD.length < 12) fail(503, 'The restaurant ordering desk is being set up. Please call or message us on WhatsApp.');
      const data = await body(request);
      if (!/^[a-zA-Z0-9-]{16,80}$/.test(data.requestKey || '')) fail(400, 'Refresh your order and try again.');
      const name = clean(data.name, 100), phone = clean(data.phone, 25), address = clean(data.address, 500), notes = clean(data.notes, 500);
      if (!name || !/^\+?[\d\s().-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g, ''))) fail(400, 'Enter your name and a valid phone number.');
      if (data.fulfillment === 'delivery' && address.length < 10) fail(400, 'Enter your complete delivery address and landmark.');
      if (!['cash', 'upi', 'razorpay'].includes(data.payment)) fail(400, 'Choose cash, UPI or Razorpay.');
      const fingerprint = hash(JSON.stringify({ items: data.items, fulfillment: data.fulfillment, rewards: data.rewards || 0, name, phone, address, notes, payment: data.payment }));
      const order = await transaction(async tx => {
        const member = await getMember(tx, request, true, true);
        const existing = (await tx.query('SELECT * FROM orders WHERE member_id=$1 AND request_key=$2', [member.id, data.requestKey]))[0];
        if (existing) {
          if (existing.fingerprint !== fingerprint) fail(409, 'This order reference was already used. Review the order before trying again.');
          return orderView(tx, existing);
        }
        if (!await limit(tx, 'order:' + member.id, 20, 3600000)) fail(429, 'Please contact the restaurant to confirm further orders.');
        const priced = await quote(tx, data, member);
        if (data.expectedSubtotal != null && priced.subtotal !== data.expectedSubtotal) fail(409, 'A menu price changed. Review your updated order.');
        const id = uid(), reference = 'VZ-' + crypto.randomBytes(6).toString('hex').toUpperCase(), date = now();
        await tx.query('INSERT INTO orders(id,reference,member_id,request_key,fingerprint,name,phone,fulfillment,address,notes,payment,status,subtotal,discount,delivery_fee,redeemed_points,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17)', [id,reference,member.id,data.requestKey,fingerprint,name,phone,data.fulfillment,address,notes,data.payment,'requested',priced.subtotal,priced.discount,priced.deliveryFee,priced.redeemedPoints,date]);
        for (const item of priced.items) await tx.query('INSERT INTO order_items(order_id,item_id,name,quantity,price) VALUES($1,$2,$3,$4,$5)', [id,item.id,item.name,item.quantity,item.price]);
        if (priced.redeemedPoints) await ledger(tx, member.id, id, 'reward_reserved', -priced.redeemedPoints);
        return orderView(tx, (await tx.query('SELECT * FROM orders WHERE id=$1', [id]))[0]);
      });
      return Response.json({ order }, { status: 201, headers: responseHeaders });
    }

    if (route === '/api/payment/webhook' && request.method === 'POST') {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!webhookSecret) fail(503, 'Payment webhook is not configured.');
      const raw = await request.text();
      if (raw.length > 32000) fail(413, 'The webhook payload is too large.');
      const supplied = Buffer.from(request.headers.get('x-razorpay-signature') || '', 'hex');
      const expected = crypto.createHmac('sha256', webhookSecret).update(raw).digest();
      if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) fail(400, 'Invalid payment webhook signature.');
      let event;
      try { event = JSON.parse(raw); } catch { fail(400, 'Invalid payment webhook payload.'); }
      if (event.event !== 'payment.captured') return Response.json({ received: true }, { headers: responseHeaders });
      const payment = event.payload?.payment?.entity;
      if (!payment?.id || !payment.order_id) fail(400, 'Payment details are missing from the webhook.');
      const result = await transaction(async tx => {
        const row = (await tx.query('SELECT * FROM orders WHERE razorpay_order_id=$1' + tx.lock, [payment.order_id]))[0];
        if (!row || row.payment !== 'razorpay' || row.delivery_fee == null) return { ignored: true };
        const amount = Number(row.subtotal) - Number(row.discount) + Number(row.delivery_fee);
        if (payment.amount !== amount || payment.currency !== 'INR' || payment.status !== 'captured') fail(409, 'Captured payment does not match the saved order.');
        if (row.paid) return { alreadyPaid: row.razorpay_payment_id === payment.id };
        const earned = Math.floor((Number(row.subtotal) - Number(row.discount)) / settings.loyalty.paisePerPoint);
        const timestamp = now();
        await tx.query("UPDATE orders SET paid=1,payment_status='captured',razorpay_payment_id=$2,payment_verified_at=$3,earned_points=$4,version=version+1,updated_at=$3 WHERE id=$1", [row.id, payment.id, timestamp, earned]);
        if (earned) await ledger(tx, row.member_id, row.id, 'earned', earned);
        return { captured: true };
      });
      return Response.json({ received: true, ...result }, { headers: responseHeaders });
    }

    if (route === '/api/payment/create' && request.method === 'POST') {
      const data = await body(request);
      if (!/^[\da-f-]{36}$/i.test(data.orderId || '')) fail(400, 'Refresh your order history and try again.');
      const order = await transaction(async tx => {
        const member = await getMember(tx, request);
        const row = (await tx.query('SELECT * FROM orders WHERE id=$1 AND member_id=$2', [data.orderId, member.id]))[0];
        if (!row) fail(404, 'That order could not be found on your rewards card.');
        if (row.payment !== 'razorpay') fail(400, 'This order was not placed with Razorpay.');
        if (row.paid) fail(409, 'This order is already marked as paid.');
        if (!['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(row.status)) fail(409, 'The restaurant must accept your order before payment is enabled.');
        if (row.delivery_fee == null) fail(409, 'The restaurant must confirm the delivery charge before payment.');
        return row;
      });
      const amount = Number(order.subtotal) - Number(order.discount) + Number(order.delivery_fee);
      if (!Number.isSafeInteger(amount) || amount <= 0) fail(400, 'The confirmed order total is invalid.');
      let razorpayOrderId = order.razorpay_order_id;
      if (!razorpayOrderId) {
        const created = await razorpayRequest('orders', 'POST', {
          amount, currency: 'INR', receipt: order.reference,
          notes: { restaurant: 'Vazhiyidam Thattukada', restaurant_order_id: order.id, order_reference: order.reference }
        });
        razorpayOrderId = created.id;
        if (!razorpayOrderId || created.amount !== amount || created.currency !== 'INR') fail(502, 'Razorpay returned an invalid payment order.');
        await transaction(async tx => {
          const current = (await tx.query('SELECT * FROM orders WHERE id=$1' + tx.lock, [order.id]))[0];
          if (!current || current.paid) fail(409, 'This order has already been paid or changed.');
          if (current.razorpay_order_id && current.razorpay_order_id !== razorpayOrderId) fail(409, 'A payment attempt already exists. Refresh your order history.');
          await tx.query("UPDATE orders SET razorpay_order_id=$2,payment_status='created',updated_at=$3 WHERE id=$1", [order.id, razorpayOrderId, now()]);
        });
      }
      return Response.json({
        keyId: process.env.RAZORPAY_KEY_ID, razorpayOrderId, amount, currency: 'INR',
        reference: order.reference, name: order.name, phone: order.phone
      }, { headers: responseHeaders });
    }
    if (route === '/api/payment/verify' && request.method === 'POST') {
      const data = await body(request);
      const orderId = clean(data.orderId, 64);
      const razorpayOrderId = clean(data.razorpay_order_id, 64);
      const paymentId = clean(data.razorpay_payment_id, 64);
      const signature = clean(data.razorpay_signature, 128);
      if (!/^[\da-f-]{36}$/i.test(orderId) || !/^order_[A-Za-z0-9]+$/.test(razorpayOrderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[\da-f]{64}$/i.test(signature)) fail(400, 'The payment response is incomplete. Refresh your order history and try again.');
      const order = await transaction(async tx => {
        const member = await getMember(tx, request);
        const row = (await tx.query('SELECT * FROM orders WHERE id=$1 AND member_id=$2', [orderId, member.id]))[0];
        if (!row) fail(404, 'That order could not be found.');
        if (row.payment !== 'razorpay' || row.razorpay_order_id !== razorpayOrderId) fail(409, 'This payment does not match the selected order.');
        if (row.paid) {
          if (row.razorpay_payment_id === paymentId) return { ...row, alreadyPaid: true };
          fail(409, 'This order already has a different verified payment.');
        }
        if (!['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(row.status)) fail(409, 'The order is not ready for payment.');
        if (row.delivery_fee == null) fail(409, 'The restaurant has not confirmed the delivery charge.');
        return row;
      });
      if (order.alreadyPaid) return Response.json({ verified: true, reference: order.reference, alreadyPaid: true }, { headers: responseHeaders });
      const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '').update(razorpayOrderId + '|' + paymentId).digest('hex');
      const supplied = Buffer.from(signature, 'hex');
      const expectedBytes = Buffer.from(expected, 'hex');
      if (supplied.length !== expectedBytes.length || !crypto.timingSafeEqual(supplied, expectedBytes)) fail(400, 'Razorpay could not verify this payment signature.');
      const amount = Number(order.subtotal) - Number(order.discount) + Number(order.delivery_fee);
      let payment = await razorpayRequest('payments/' + paymentId);
      if (payment.order_id !== razorpayOrderId || payment.amount !== amount || payment.currency !== 'INR') fail(409, 'The payment amount or order reference does not match.');
      if (payment.status === 'authorized') payment = await razorpayRequest('payments/' + paymentId + '/capture', 'POST', { amount, currency: 'INR' });
      if (payment.status !== 'captured') fail(409, 'Razorpay has not confirmed a captured payment yet. Refresh and try again shortly.');
      const saved = await transaction(async tx => {
        const current = (await tx.query('SELECT * FROM orders WHERE id=$1' + tx.lock, [orderId]))[0];
        if (!current) fail(404, 'That order could not be found.');
        if (current.paid) {
          if (current.razorpay_payment_id === paymentId) return orderView(tx, current);
          fail(409, 'This order already has a verified payment.');
        }
        const earned = Math.floor((Number(current.subtotal) - Number(current.discount)) / settings.loyalty.paisePerPoint);
        const timestamp = now();
        await tx.query("UPDATE orders SET paid=1,payment_status='captured',razorpay_payment_id=$2,payment_signature=$3,payment_verified_at=$4,earned_points=$5,version=version+1,updated_at=$4 WHERE id=$1", [orderId, paymentId, signature, timestamp, earned]);
        if (earned) await ledger(tx, current.member_id, orderId, 'earned', earned);
        return orderView(tx, (await tx.query('SELECT * FROM orders WHERE id=$1', [orderId]))[0]);
      });
      return Response.json({ verified: true, reference: saved.reference, order: saved }, { headers: responseHeaders });
    }

    if (route === '/api/staff/login' && request.method === 'POST') {
      const allowed = await transaction(tx => limit(tx, 'login:' + ip, 8, 900000));
      if (!allowed) fail(429, 'Too many sign-in attempts. Please wait 15 minutes.');
      const password = process.env.STAFF_PASSWORD;
      if (!password || password.length < 12) fail(503, 'The owner needs to set a staff password before the dashboard opens.');
      const input = await body(request);
      const supplied = crypto.scryptSync(String(input.password ?? '').slice(0, 500), 'vazhiyidam-staff', 32);
      const expected = crypto.scryptSync(password, 'vazhiyidam-staff', 32);
      if (!crypto.timingSafeEqual(supplied, expected)) fail(401, 'The password is incorrect.');
      const token = secret();
      await transaction(tx => tx.query('INSERT INTO staff_sessions(secret_hash,expires_at,credential_hash) VALUES($1,$2,$3)', [hash(token),new Date(Date.now()+43200000).toISOString(),hash(password)]));
      return Response.json({ signedIn: true }, { headers: { ...responseHeaders, 'Set-Cookie': cookie(request, 'vz_staff', token, 43200) } });
    }
    if (route === '/api/staff/logout' && request.method === 'POST') {
      await transaction(tx => tx.query('DELETE FROM staff_sessions WHERE secret_hash=$1', [hash(cookies(request).vz_staff || '')]));
      return Response.json({ signedIn: false }, { headers: { ...responseHeaders, 'Set-Cookie': cookie(request, 'vz_staff', '', 0) } });
    }
    if (route === '/api/staff/orders' && request.method === 'GET') {
      const result = await transaction(async tx => {
        await staff(tx, request);
        const active = url.searchParams.get('view') !== 'all';
        const cursor = url.searchParams.get('cursor') || '';
        const [date, id] = cursor.split('|');
        const filters = [active ? "status NOT IN ('completed','cancelled')" : '1=1'];
        const args = [];
        if (date && id) { filters.push('(created_at>$1 OR (created_at=$1 AND id>$2))'); args.push(date, id); }
        const rows = await tx.query('SELECT * FROM orders WHERE ' + filters.join(' AND ') + ' ORDER BY created_at,id LIMIT 101', args);
        const hasMore = rows.length > 100; const page = rows.slice(0,100); const last = page.at(-1);
        return { orders: await Promise.all(page.map(order => orderView(tx, order))), cursor: hasMore ? `${last.created_at}|${last.id}` : null };
      });
      return Response.json(result, { headers: responseHeaders });
    }
    const orderMatch = route.match(/^\/api\/staff\/orders\/([\da-f-]+)$/);
    if (orderMatch && request.method === 'PATCH') {
      const data = await body(request);
      const order = await transaction(async tx => {
        await staff(tx, request);
        const row = (await tx.query('SELECT * FROM orders WHERE id=$1' + tx.lock,[orderMatch[1]]))[0];
        if (!row) fail(404,'Order not found.');
        if (row.version !== data.version) fail(409,'Another staff member updated this order. Refresh before trying again.');
        const next = data.status || row.status;
        if (next !== row.status && !transitions[row.status]?.includes(next)) fail(400,'That order status change is unavailable.');
        if (row.fulfillment === 'delivery' && row.status === 'requested' && next === 'accepted' && data.areaConfirmed !== true) fail(400, 'Verify that the delivery address is within 5 km.');
        if (next === 'out_for_delivery' && row.fulfillment !== 'delivery') fail(400,'This order is for pickup.');
        if (next === 'ready' && row.fulfillment === 'delivery') fail(400,'Use out for delivery for this order.');
        if (['completed','cancelled'].includes(row.status)) fail(409,'This order is already closed.');
        if (next === 'cancelled' && row.paid) fail(400,'A paid order needs a payment refund review before cancellation.');
        const fee = data.deliveryFee == null ? row.delivery_fee : data.deliveryFee;
        if (fee != null && !integer(fee,0,1000000)) fail(400,'Enter a valid delivery fee.');
        if (row.fulfillment === 'pickup' && fee !== 0) fail(400,'Pickup orders have no delivery fee.');
        if (row.fulfillment === 'delivery' && settings.delivery.feePaise === 0 && fee !== 0) fail(400,'Delivery is free for eligible orders.');
        if (row.paid && fee !== row.delivery_fee) fail(400,'A paid order’s total cannot be changed.');
        if (row.razorpay_order_id && fee !== row.delivery_fee) fail(400,'A Razorpay checkout has already been created for this total. Do not change the delivery fee; contact the customer to cancel and recreate the order.');
        if (!['requested', 'cancelled'].includes(next) && fee == null) fail(400,'Confirm the delivery fee before accepting this order.');
        const paid = row.paid || data.paid === true;
        if (paid && fee == null) fail(400,'Confirm the delivery fee before recording payment.');
        if (next === 'completed' && !paid) fail(400,'Record payment before completing the order.');
        const earned = paid ? Math.floor((row.subtotal-row.discount)/settings.loyalty.paisePerPoint) : 0;
        if (paid && !row.paid && earned) await ledger(tx,row.member_id,row.id,'earned',earned);
        if (next === 'cancelled' && row.redeemed_points) await ledger(tx,row.member_id,row.id,'reward_returned',row.redeemed_points);
        await tx.query('UPDATE orders SET status=$2,delivery_fee=$3,estimate=$4,paid=$5,payment_status=CASE WHEN $5=1 AND payment_status='pending' THEN 'verified' ELSE payment_status END,earned_points=$6,version=version+1,updated_at=$7 WHERE id=$1', [row.id,next,fee,clean(data.estimate ?? row.estimate,100),paid?1:0,earned,now()]);
        return orderView(tx,(await tx.query('SELECT * FROM orders WHERE id=$1',[row.id]))[0]);
      });
      return Response.json({order},{headers:responseHeaders});
    }
    if (route === '/api/staff/menu' && request.method === 'PATCH') {
      const data = await body(request);
      if (!catalog.items.some(item=>item.id===data.id) || typeof data.available !== 'boolean' || (data.price != null && !integer(data.price,0,10000000))) fail(400,'Enter a valid menu item and price.');
      await transaction(async tx=>{ await staff(tx,request); await tx.query('INSERT INTO menu_state(item_id,available,price) VALUES($1,$2,$3) ON CONFLICT(item_id) DO UPDATE SET available=$2,price=$3',[data.id,data.available?1:0,data.price]); });
      return Response.json({saved:true},{headers:responseHeaders});
    }
    fail(404, 'This service could not be found.');
  } catch (error) {
    if (!error.status) console.error('Request failed', requestId, error.code || error.name);
    return Response.json({ error: error.status ? error.message : 'The service is temporarily unavailable. Please retry with the same order or call the restaurant.', requestId }, { status: error.status || 503, headers: responseHeaders });
  }
}

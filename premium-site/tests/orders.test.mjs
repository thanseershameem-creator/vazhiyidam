import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'vazhiyidam-tests-'));
process.env.SQLITE_PATH = path.join(directory, 'orders.sqlite');
process.env.STAFF_PASSWORD = crypto.randomBytes(24).toString('hex');
const { handle } = await import('../server/api.mjs');

function client() {
  let cookie = '';
  const ip = crypto.randomUUID();
  return {
    async call(route, data, method = data ? 'POST' : 'GET') {
      const response = await handle(new Request('https://restaurant.test/api/' + route, {
        method, headers: { cookie, 'Content-Type': 'application/json', Origin: 'https://restaurant.test' },
        ...(data ? { body: JSON.stringify(data) } : {})
      }), { ip });
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      return { status: response.status, body: await response.json(), headers: response.headers };
    }
  };
}
const staff = client();
const user = client();
const pickup = (overrides = {}) => ({ name: 'Test Customer', phone: '9876543210', fulfillment: 'pickup', address: '', notes: '', payment: 'cash', items: [{ id: 'beverages-tea', quantity: 1 }], rewards: 0, requestKey: crypto.randomUUID(), ...overrides });
let initial;

test('catalog has the confirmed Kizhi price and delivery rules', async () => {
  const result = await user.call('catalog');
  assert.equal(result.status, 200);
  assert.equal(result.body.items.find(item => item.id === 'biriyanis-kizhi-biriyani').price, 13000);
  assert.equal(result.body.settings.delivery.minimumPaise, 0);
  assert.equal(result.body.settings.delivery.feePaise, 2000);
  assert.equal(result.body.settings.delivery.radiusKm, 5);
});
test('a private card can be created and restored without exposing another card', async () => {
  const result = await user.call('member', {});
  assert.equal(result.status, 200);
  assert.match(result.headers.get('set-cookie'), /HttpOnly.*SameSite=Lax.*Secure/);
  initial = result.body.member;
  const pass = await user.call('member/pass');
  const other = client();
  assert.equal((await other.call('member')).body.member, null);
  assert.equal((await other.call('member/restore', { accessCode: 'wrong-code' })).status, 400);
  assert.equal((await other.call('member/restore', { accessCode: pass.body.accessCode })).body.member.id, initial.id);
});
test('staff orders and menu writes require a staff session', async () => {
  assert.equal((await user.call('staff/orders')).status, 401);
  assert.equal((await user.call('staff/menu', { id: 'beverages-tea', price: 1, available: true }, 'PATCH')).status, 401);
  assert.equal((await staff.call('staff/login', { password: 'wrong' })).status, 401);
  assert.equal((await staff.call('staff/login', { password: process.env.STAFF_PASSWORD })).status, 200);
});
test('server prices defeat forged prices and invalid quantities', async () => {
  const data = pickup({ items: [{ id: 'beverages-tea', quantity: 2, price: 1 }] });
  const quote = await user.call('quote', data);
  assert.equal(quote.body.subtotal, 2000);
  assert.equal((await user.call('quote', pickup({ items: [{ id: 'beverages-tea', quantity: -1 }] }))).status, 400);
  assert.equal((await user.call('quote', pickup({ items: [{ id: 'beverages-tea', quantity: 1 }, { id: 'beverages-tea', quantity: 1 }] }))).status, 400);
  assert.equal((await user.call('quote', pickup({ items: [{ id: 'fish-sardine-fry', quantity: 1 }] }))).status, 409);
});
test('delivery charges the flat fee on every order', async () => {
  const small = await user.call('orders', pickup({ fulfillment: 'delivery', address: 'Test address in Chathanpara' }));
  assert.equal(small.status, 201);
  assert.equal(small.body.order.delivery_fee, 2000);
  const result = await user.call('orders', pickup({ fulfillment: 'delivery', address: 'Test address in Chathanpara', items: [{ id: 'biriyanis-kizhi-biriyani', quantity: 2 }] }));
  assert.equal(result.status, 201);
  assert.equal(result.body.order.total, 28000);
  assert.equal(result.body.order.delivery_fee, 2000);
  const rejected = await staff.call('staff/orders/' + result.body.order.id, { status: 'accepted', version: 1 }, 'PATCH');
  assert.equal(rejected.status, 400);
  const accepted = await staff.call('staff/orders/' + result.body.order.id, { status: 'accepted', areaConfirmed: true, estimate: '30 minutes', version: 1 }, 'PATCH');
  assert.equal(accepted.status, 200);
});
test('concurrent retries create a single saved order', async () => {
  const data = pickup();
  const results = await Promise.all(Array.from({ length: 12 }, () => user.call('orders', data)));
  assert.ok(results.every(result => result.status === 201));
  assert.equal(new Set(results.map(result => result.body.order.id)).size, 1);
  assert.equal((await user.call('orders', { ...data, notes: 'changed' })).status, 409);
});
test('points are credited once after verified payment, and stale staff changes cannot double-credit', async () => {
  const create = await user.call('orders', pickup({ items: [{ id: 'meals-beef-meals', quantity: 10 }] }));
  const order = create.body.order;
  assert.equal((await user.call('member')).body.member.points, 0);
  const paid = await staff.call('staff/orders/' + order.id, { version: 1, paid: true }, 'PATCH');
  assert.equal(paid.status, 200);
  assert.equal(paid.body.order.earned_points, 140);
  const duplicate = await staff.call('staff/orders/' + order.id, { version: 1, paid: true }, 'PATCH');
  assert.equal(duplicate.status, 409);
  assert.equal((await user.call('member')).body.member.points, 140);
  const edited = await staff.call('staff/orders/' + order.id, { version: 2, paid: true, estimate: 'Ready soon' }, 'PATCH');
  assert.equal(edited.status, 200);
  assert.equal((await user.call('member')).body.member.points, 140);
  assert.equal((await staff.call('staff/orders/' + order.id, { version: 3, status: 'cancelled' }, 'PATCH')).status, 400);
});
test('concurrent reward reservations cannot spend the same points twice, and cancellation returns them once', async () => {
  const first = pickup({ items: [{ id: 'meals-beef-meals', quantity: 1 }], rewards: 1 });
  const second = pickup({ items: [{ id: 'meals-beef-meals', quantity: 1 }], rewards: 1 });
  const results = await Promise.all([user.call('orders', first), user.call('orders', second)]);
  assert.equal(results.filter(result => result.status === 201).length, 1);
  assert.equal(results.filter(result => result.status === 409).length, 1);
  assert.equal((await user.call('member')).body.member.points, 40);
  const created = results.find(result => result.status === 201).body.order;
  assert.equal(created.total, 9000);
  const winningRequest = results[0].status === 201 ? first : second;
  const retry = await user.call('orders', winningRequest);
  assert.equal(retry.status, 201);
  assert.equal(retry.body.order.id, created.id);
  assert.equal((await user.call('member')).body.member.points, 40);
  assert.equal((await staff.call('staff/orders/' + created.id, { version: 1, status: 'cancelled' }, 'PATCH')).status, 200);
  assert.equal((await user.call('member')).body.member.points, 140);
  assert.equal((await staff.call('staff/orders/' + created.id, { version: 2, status: 'cancelled' }, 'PATCH')).status, 409);
});
test('reward discounts reduce the amount earning new points', async () => {
  const created = await user.call('orders', pickup({ items: [{ id: 'meals-beef-meals', quantity: 1 }], rewards: 1 }));
  const paid = await staff.call('staff/orders/' + created.body.order.id, { version: 1, paid: true }, 'PATCH');
  assert.equal(paid.body.order.earned_points, 9);
  assert.equal((await user.call('member')).body.member.points, 49);
});
test('unavailable items and changed menu prices require review', async () => {
  assert.equal((await staff.call('staff/menu', { id: 'beverages-tea', available: false, price: 1000 }, 'PATCH')).status, 200);
  assert.equal((await user.call('orders', pickup())).status, 409);
  assert.equal((await staff.call('staff/menu', { id: 'beverages-tea', available: true, price: 1200 }, 'PATCH')).status, 200);
  assert.equal((await user.call('orders', pickup({ expectedSubtotal: 1000 }))).status, 409);
  await staff.call('staff/menu', { id: 'beverages-tea', available: true, price: 1000 }, 'PATCH');
});
test('100 concurrent customers’ order requests are retained with unique references', async () => {
  const clients = Array.from({ length: 20 }, client);
  await Promise.all(clients.map(current => current.call('member', {})));
  const started = performance.now();
  const results = await Promise.all(clients.flatMap(current => Array.from({ length: 5 }, () => current.call('orders', pickup()))));
  assert.ok(results.every(result => result.status === 201));
  assert.equal(new Set(results.map(result => result.body.order.reference)).size, 100);
  console.log('LOCAL SQLITE BENCHMARK: 100 concurrent order requests saved in ' + Math.round(performance.now() - started) + 'ms.');
  let page = await staff.call('staff/orders');
  assert.equal(page.status, 200);
  let all = [...page.body.orders];
  while (page.body.cursor) { page = await staff.call('staff/orders?cursor=' + encodeURIComponent(page.body.cursor)); all.push(...page.body.orders); }
  for (const result of results) assert.ok(all.some(order => order.id === result.body.order.id));
});
test('cross-origin writes and invalid payloads are rejected', async () => {
  const response = await handle(new Request('https://restaurant.test/api/member', { method: 'POST', headers: { Origin: 'https://elsewhere.test', 'Content-Type': 'application/json' }, body: '{}' }));
  assert.equal(response.status, 403);
  assert.equal((await user.call('orders', pickup({ phone: '123' }))).status, 400);
});

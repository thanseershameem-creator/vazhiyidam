document.documentElement.classList.add('js');
const githubPages = document.documentElement.dataset.hosting === 'github-pages';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const money = amount => '₹' + (amount / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const checkoutPhone = () => catalog.settings.orderPhone || catalog.settings.phone;
function currentOrderReference() {
  const signature = JSON.stringify([...cart]);
  try {
    const saved = JSON.parse(sessionStorage.getItem('vzh-order-reference'));
    if (saved?.signature === signature) return saved.reference;
  } catch { /* Generate a reference for this basket. */ }
  const timestamp = Date.now().toString(36).toUpperCase().slice(-6);
  const random = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0');
  const reference = `VZH-${timestamp}-${random}`;
  try { sessionStorage.setItem('vzh-order-reference', JSON.stringify({ signature, reference })); } catch { /* The reference remains visible during this visit. */ }
  return reference;
}
function upiPaymentUri(amountPaise) {
  const params = new URLSearchParams({ pa: catalog.settings.upiId, pn: 'Vazhiyidam', am: (amountPaise / 100).toFixed(2), cu: 'INR', tn: `Order ${currentOrderReference()}`, tr: currentOrderReference() });
  return 'upi://pay?' + params.toString();
}
const statusNames = { requested:'Awaiting restaurant confirmation', accepted:'Accepted', preparing:'In the kitchen', ready:'Ready for pickup', out_for_delivery:'On the way', completed:'Completed', cancelled:'Cancelled' };
const cartDialog = $('#cart-dialog');
const memberDialog = $('#member-dialog');
const checkout = $('#checkout-form');
const cartKey = 'vzh-premium-cart';
let catalog;
let items = new Map();
let cart = new Map();
let favourites = new Set();
let member = null;
let memberOrders = [];
let category = 'all';
let visibleLimit = 12;
let pollTimer;
let toastTimer;
let accessCode = '';
let pendingAttempt = null;
let suspendedCart = null;
let directPurchase = false;
let activeSlide = 0;
let slideTimer;
let carouselPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let carouselHeld = false;

function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Shopping continues for this visit. */ }
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 2800);
}
async function api(route, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('/api/' + route, {
      ...options, credentials: 'same-origin', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...options.headers }
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'The service is unavailable. Please call the restaurant.');
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The connection timed out. Your request may be saved. Retry to confirm the same order, or check My orders.');
    throw error;
  } finally { clearTimeout(timer); }
}
function setError(element, message) {
  element.hidden = !message;
  element.textContent = message || '';
}
function openDialog(dialog) {
  if (cartDialog.open) cartDialog.close();
  if (memberDialog.open) memberDialog.close();
  dialog.showModal();
}
function entries() {
  return [...cart].map(([id, quantity]) => ({ ...items.get(id), quantity }));
}
function subtotal() {
  return entries().reduce((sum, item) => sum + item.price * item.quantity, 0);
}
function sanitizeCart(raw) {
  const result = new Map();
  const source = Array.isArray(raw) ? raw : Object.entries(raw || {}).map(([id, value]) => [id, value.qty]);
  for (let [id, quantity] of source) {
    if (id === 'fish-fish-curry') id = 'curries-fish-curry';
    if (id === 'special-kizhi-biriyani') id = 'biriyanis-kizhi-biriyani';
    const item = items.get(id);
    if (item?.available !== false && item?.price != null && Number.isSafeInteger(quantity) && quantity > 0) result.set(id, Math.min(99, quantity));
  }
  return result;
}
function renderMenu() {
  const search = $('#menu-search').value.trim().normalize('NFC').toLocaleLowerCase();
  const savedOnly = $('#favourites-only').checked;
  const matching = catalog.items.filter(item => (category === 'all' || category === item.category)
    && (!savedOnly || favourites.has(item.id))
    && (item.name + ' ' + item.ml).normalize('NFC').toLocaleLowerCase().includes(search));
  const shown = new Set(matching.slice(0, visibleLimit).map(item => item.id));
  for (const row of $$('#menu-list .menu-item')) {
    const item = items.get(row.dataset.item);
    row.hidden = !shown.has(item.id);
    const action = row.querySelector('.item-actions');
    const saveButton = `<button class="save-dish" type="button" data-save="${item.id}" aria-label="Save ${escape(item.name)} as a favourite" aria-pressed="${favourites.has(item.id)}">${favourites.has(item.id) ? 'Saved' : 'Save'}</button>`;
    action.innerHTML = item.available === false
      ? `<span class="subtle">Unavailable today</span>${saveButton}`
      : item.price == null
        ? `<a class="text-link" href="https://wa.me/${catalog.settings.phone}?text=${encodeURIComponent('Hi Vazhiyidam, please confirm today’s price and availability for ' + item.name)}">Ask today’s price<span class="arrow-icon" aria-hidden="true"></span></a>${saveButton}`
        : `<span class="item-price">${money(item.price)}</span><span class="dish-actions"><button class="add-button" type="button" data-add="${item.id}" aria-label="Add ${escape(item.name)} to order">Add <span aria-hidden="true">+</span></button><button class="buy-button" type="button" data-buy="${item.id}" aria-label="Buy one ${escape(item.name)} now">Buy now</button></span>${saveButton}`;
  }
  $('#menu-results').textContent = matching.length + (matching.length === 1 ? ' dish' : ' dishes') + (savedOnly ? ' in your favourites' : ' to choose from');
  $('#menu-empty').hidden = matching.length !== 0;
  $('#show-more').hidden = matching.length <= visibleLimit;
  $('#show-more').textContent = 'Show more dishes (' + Math.max(0, matching.length - visibleLimit) + ')';
  $('#clear-filters').hidden = !search && !savedOnly && category === 'all';
  $$('[data-category]').filter(button => button.tagName === 'BUTTON').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category === category)));
}
function renderCart() {
  const list = entries();
  const count = list.reduce((sum, item) => sum + item.quantity, 0);
  $$('[data-count]').forEach(badge => { badge.textContent = count; badge.hidden = !count; });
  $('#floating-cart').hidden = !count;
  document.body.classList.toggle('has-cart', Boolean(count));
  $('#floating-count').textContent = count + (count === 1 ? ' item' : ' items');
  $('#floating-total').textContent = money(subtotal());
  $('#cart-empty').hidden = Boolean(count);
  checkout.hidden = !count;
  $('#upi-confirmed').checked = false;
  $('#cart-items').innerHTML = list.map(item => `<div class="cart-line"><div><strong>${escape(item.name)}</strong><small>${money(item.price * item.quantity)}</small></div><div class="quantity"><button type="button" data-change="${item.id}" data-delta="-1" aria-label="Remove one ${escape(item.name)}">−</button><span>${item.quantity}</span><button type="button" data-change="${item.id}" data-delta="1" aria-label="Add one more ${escape(item.name)}">+</button></div></div>`).join('');
  if (!directPurchase) save(cartKey, [...cart]);
  renderTotals();
}
function renderTotals() {
  const delivery = checkout.elements.fulfillment.value === 'delivery';
  $('#address-field').hidden = !delivery;
  checkout.elements.address.required = delivery;
  $('#delivery-note').hidden = !delivery;
  const amount = subtotal();
  const maximum = Math.min(Math.floor((member?.points || 0) / 100), Math.floor(amount / 5000));
  checkout.elements.rewards.max = maximum;
  if (Number(checkout.elements.rewards.value) > maximum) checkout.elements.rewards.value = maximum;
  const blocks = Math.max(0, Math.min(maximum, Number(checkout.elements.rewards.value) || 0));
  const discount = blocks * 5000;
  const fee = delivery ? catalog.settings.delivery.feePaise : 0;
  const due = Math.max(0, amount - discount + (fee || 0));
  const reference = currentOrderReference();
  $('#cart-totals').innerHTML = `<p><span>Food subtotal</span><span>${money(amount)}</span></p>${discount ? `<p><span>Rewards discount</span><span>−${money(discount)}</span></p>` : ''}${delivery ? `<p><span>Delivery within ${catalog.settings.delivery.radiusKm} km</span><span>${fee == null ? 'To confirm' : fee === 0 ? 'Free' : money(fee)}</span></p>` : ''}<p class="total"><span>${fee == null ? 'Food total' : 'Order total'}</span><span>${money(due)}</span></p>`;
  $('#checkout-points').textContent = member ? `${member.points} points available · 100 points = ₹50 off` : 'A private rewards card will keep your order and earned points.';
  if (githubPages) $('#checkout-points').textContent = 'Earn about ' + Math.floor(amount / 1000) + ' points after staff confirm payment. Ask us to confirm your balance.';
  const paymentMethod = checkout.elements.payment.value;
  $('#upi-payment').hidden = paymentMethod !== 'upi';
  $('#razorpay-payment').hidden = paymentMethod !== 'razorpay';
  $('#razorpay-total').textContent = money(due);
  $('#upi-total').textContent = money(due);
  $('#order-reference').textContent = reference;
  $('#upi-pay-button').textContent = 'Pay ' + money(due) + ' with UPI app';
  $('#upi-pay-button').dataset.amount = String(due);
  $('#upi-pay-button').disabled = !$('#upi-confirmed').checked || due <= 0;
  $('#upi-payment-confirm').href = 'https://wa.me/' + checkoutPhone() + '?text=' + encodeURIComponent(`Hi Vazhiyidam, I paid ${money(due)} by UPI for order ${reference}. Please confirm receipt. UTR/transaction reference: `);
  const lines = listMessage();
  $('#whatsapp-order').href = 'https://wa.me/' + checkoutPhone() + '?text=' + encodeURIComponent(lines);
}
function listMessage() {
  const list = entries().map(item => `${item.quantity} × ${item.name} (${money(item.price * item.quantity)})`);
  return ['Hi Vazhiyidam, I would like to request an order:', '', 'Order reference: ' + currentOrderReference(), ...list, '', 'Food subtotal: ' + money(subtotal()), 'Type: ' + checkout.elements.fulfillment.value, 'Payment preference: ' + checkout.elements.payment.value, 'Name: ' + checkout.elements.name.value.trim(), 'Phone: ' + checkout.elements.phone.value.trim(), ...(checkout.elements.fulfillment.value === 'delivery' ? ['Delivery request within 5 km', 'Address: ' + checkout.elements.address.value.trim()] : []), ...(checkout.elements.notes.value.trim() ? ['Requests: ' + checkout.elements.notes.value.trim()] : []), 'Please confirm availability, total and timing before preparation.'].join('\n');
}
function validateCheckout() {
  setError($('#checkout-error'), '');
  if (!checkout.reportValidity()) return false;
  const raw = Object.fromEntries(new FormData(checkout));
  const phone = raw.phone.replace(/\D/g, '');
  if (phone.length < 10 || phone.length > 15 || !/^\+?[\d\s().-]+$/.test(raw.phone)) { setError($('#checkout-error'), 'Enter a valid WhatsApp phone number with 10 to 15 digits.'); checkout.elements.phone.focus(); return false; }
  if (raw.fulfillment === 'delivery' && subtotal() < catalog.settings.delivery.minimumPaise) { setError($('#checkout-error'), 'Free delivery within 5 km requires a food subtotal of ₹200 or more. Please add dishes or choose pickup.'); return false; }
  if (raw.fulfillment === 'delivery' && raw.address.trim().length < 10) { setError($('#checkout-error'), 'Add your complete delivery address and a nearby landmark.'); checkout.elements.address.focus(); return false; }
  return true;
}
async function refreshMember() {
  const result = await api('member');
  member = result.member;
  memberOrders = result.orders;
  let pending = pendingAttempt;
  try { pending ||= JSON.parse(sessionStorage.getItem('vzh-pending-order')); } catch { /* No pending attempt. */ }
  const recovered = pending && memberOrders.find(order => order.requestKey === pending.key);
  if (recovered) {
    let previous;
    try { previous = JSON.parse(pending.signature); } catch { previous = null; }
    const sameBasket = Array.isArray(previous?.items) && JSON.stringify(previous.items) === JSON.stringify([...cart].map(([id, quantity]) => ({ id, quantity })));
    if (sameBasket) { cart.clear(); renderCart(); }
    pendingAttempt = null;
    try { sessionStorage.removeItem('vzh-pending-order'); } catch { /* The private order history also holds the receipt. */ }
    toast('Your order ' + recovered.reference + ' is saved. Open My orders for updates.');
  }
  renderMember();
  renderTotals();
  return member;
}
async function ensureMember() {
  if (member) return member;
  const result = await api('member', { method: 'POST', body: '{}' });
  member = result.member;
  renderMember();
  return member;
}
function renderMember() {
  $('#member-intro').hidden = Boolean(member);
  $('#member-content').hidden = !member;
  if (!member) return;
  $('#member-points').textContent = member.points.toLocaleString('en-IN');
  $('#member-next').textContent = member.points >= 100 ? `₹${Math.floor(member.points / 100) * 50} in rewards available` : `${100 - member.points} points to your next ₹50 reward`;
  $('#member-orders').innerHTML = memberOrders.length ? memberOrders.map(order => `<article class="order-history-card"><span class="order-status">${escape(statusNames[order.status])}</span><h4>${escape(order.reference)}</h4><p>${new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST · ${escape(order.fulfillment)}</p><p>${order.items.map(item => escape(item.quantity + ' × ' + item.name)).join(', ')}</p><p><strong>${order.total == null ? 'Food total ' + money(order.subtotal - order.discount) + ' · delivery fee to confirm' : money(order.total)}</strong> · ${order.paid ? 'Payment confirmed' : 'Payment pending'}</p>${order.estimate ? `<p>Restaurant timing: ${escape(order.estimate)}</p>` : ''}${order.earned_points ? `<p>${order.earned_points} loyalty points earned</p>` : ''}${order.redeemed_points ? `<p>${order.redeemed_points} points ${order.status === 'cancelled' ? 'returned' : 'reserved for this reward'}</p>` : ''}${order.payment === "razorpay" && !order.paid && ["accepted", "preparing", "ready", "out_for_delivery"].includes(order.status) ? `<button class="button gold" type="button" data-pay-order="${order.id}">Pay securely with Razorpay</button>` : ""}<button class="text-button" type="button" data-reorder="${order.id}">Order these again<span class="arrow-icon" aria-hidden="true"></span></button></article>`).join('') : '<p class="empty-state">Your first good meal is waiting. Saved orders will appear here.</p>';
}
async function openMember() {
  openDialog(memberDialog);
  setError($('#member-error'), '');
  if (githubPages) {
    $('#member-intro').hidden = false;
    $('#member-content').hidden = true;
    $('.restore-details').hidden = true;
    $('#member-intro').innerHTML = '<p>Earn 10 points for every ₹100 paid. Every 100 points gives ₹50 off a later bill. Vazhiyidam staff confirm points after payment.</p><p>This GitHub Pages menu does not store balances or order history. Ask for your balance on WhatsApp after a paid visit.</p><a class="button gold" target="_blank" rel="noopener" href="https://wa.me/' + catalog.settings.phone + '?text=' + encodeURIComponent('Hi Vazhiyidam, please confirm my rewards points balance.') + '">Ask about my points<span class="arrow-icon" aria-hidden="true"></span></a>';
    return;
  }
  try { await refreshMember(); } catch (error) { setError($('#member-error'), error.message); }
  clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    if (!memberDialog.open || document.hidden) return;
    try { await refreshMember(); setError($('#member-error'), ''); }
    catch (error) { setError($('#member-error'), error.message); }
  }, 5000);
}
async function openCart() {
  $('#order-success').hidden = true;
  renderCart();
  openDialog(cartDialog);
  if (!githubPages) try { await refreshMember(); } catch { /* The order form retains its call and WhatsApp links. */ }
}
function hours() {
  const minute = (Math.floor(Date.now() / 60000) + 330) % 1440;
  const open = minute >= catalog.settings.hours.openMinutes && minute < catalog.settings.hours.closeMinutes;
  $('#open-status').textContent = open ? 'Open now · scheduled hours' : 'Closed now · opens at 5 AM IST';
  $('#open-status').classList.toggle('closed', !open);
  $('#hours-note').hidden = open;
}
function stopSlideTimer() { clearTimeout(slideTimer); }
function scheduleSlide() {
  stopSlideTimer();
  if (carouselPaused || carouselHeld || document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  slideTimer = setTimeout(() => { showSlide(activeSlide + 1); scheduleSlide(); }, 6000);
}
function showSlide(index) {
  const slides = $$('#dish-track .dish-slide');
  if (!slides.length) return;
  activeSlide = (index + slides.length) % slides.length;
  slides.forEach((slide, position) => {
    const active = position === activeSlide;
    slide.setAttribute('aria-hidden', String(!active));
    slide.inert = !active;
  });
  $('#dish-track').style.transform = `translateX(-${activeSlide * 100}%)`;
  $$('#dish-slider [data-slide-dot]').forEach(dot => dot.setAttribute('aria-current', String(Number(dot.dataset.slideDot) === activeSlide)));
  scheduleSlide();
}
function initializeSlider() {
  const slider = $('#dish-slider');
  if (!slider) return;
  const pause = $('[data-slide-pause]');
  const syncPause = () => {
    pause.setAttribute('aria-pressed', String(carouselPaused));
    pause.setAttribute('aria-label', carouselPaused ? 'Play slideshow' : 'Pause slideshow');
    pause.textContent = carouselPaused ? 'Play' : 'Pause';
  };
  slider.querySelectorAll('.dish-slide').forEach((slide, index) => { slide.inert = index !== 0; });
  $('[data-slide-prev]').addEventListener('click', () => showSlide(activeSlide - 1));
  $('[data-slide-next]').addEventListener('click', () => showSlide(activeSlide + 1));
  slider.querySelectorAll('[data-slide-dot]').forEach(dot => dot.addEventListener('click', () => showSlide(Number(dot.dataset.slideDot))));
  pause.addEventListener('click', () => { carouselPaused = !carouselPaused; syncPause(); scheduleSlide(); });
  slider.addEventListener('pointerenter', () => { carouselHeld = true; stopSlideTimer(); });
  slider.addEventListener('pointerleave', () => { carouselHeld = false; scheduleSlide(); });
  slider.addEventListener('focusin', () => { carouselHeld = true; stopSlideTimer(); });
  slider.addEventListener('focusout', event => {
    if (!slider.contains(event.relatedTarget)) { carouselHeld = false; scheduleSlide(); }
  });
  document.addEventListener('visibilitychange', scheduleSlide);
  syncPause();
  showSlide(0);
}
function requestKey(data) {
  const signature = JSON.stringify(data);
  let previous = pendingAttempt;
  try { previous ||= JSON.parse(sessionStorage.getItem('vzh-pending-order')); } catch { /* Start a new attempt. */ }
  if (previous?.signature === signature) { pendingAttempt = previous; return previous.key; }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  pendingAttempt = { signature, key };
  try { sessionStorage.setItem('vzh-pending-order', JSON.stringify(pendingAttempt)); } catch { /* The button remains disabled while sending. */ }
  return key;
}

async function start() {
  catalog = await fetch('catalog.json').then(response => response.json());
  if (githubPages) $('#razorpay-option').hidden = true;
  catalog.items.forEach(item => { item.available = true; });
  items = new Map(catalog.items.map(item => [item.id, item]));
  const previous = stored(cartKey, null);
  cart = sanitizeCart(previous || stored('vzh-order-v1', {}));
  const saved = stored('vzh-favourites', []);
  favourites = new Set(Array.isArray(saved) ? saved.filter(id => items.has(id)) : []);
  renderMenu(); renderCart(); hours();
  setInterval(hours, 60000);
  $('#year').textContent = new Date().getFullYear();
  initializeSlider();

  $('.nav-toggle').addEventListener('click', () => {
    const open = $('.nav-toggle').getAttribute('aria-expanded') !== 'true';
    $('.nav-toggle').setAttribute('aria-expanded', String(open));
    $('#main-nav').classList.toggle('nav-open', open);
  });
  $('#main-nav').addEventListener('click', event => {
    if (event.target.closest('a,button')) {
      $('#main-nav').classList.remove('nav-open');
      $('.nav-toggle').setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      $('#main-nav').classList.remove('nav-open');
      $('.nav-toggle').setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('click', event => {
    const buy = event.target.closest('[data-buy]');
    if (buy) {
      const item = items.get(buy.dataset.buy);
      if (!item?.available || item.price == null || directPurchase) return;
      suspendedCart = new Map(cart);
      directPurchase = true;
      cart = new Map([[item.id, 1]]);
      openCart();
      setTimeout(() => checkout.elements.name.focus(), 0);
      return;
    }
    const add = event.target.closest('[data-add]');
    if (add) {
      const item = items.get(add.dataset.add);
      if (!item?.available || item.price == null) return;
      cart.set(item.id, Math.min(99, (cart.get(item.id) || 0) + 1));
      renderCart(); toast(item.name + ' added to your order.'); return;
    }
    const saveButton = event.target.closest('[data-save]');
    if (saveButton) {
      const id = saveButton.dataset.save;
      if (favourites.has(id)) favourites.delete(id); else favourites.add(id);
      save('vzh-favourites', [...favourites]);
      renderMenu();
      $(`[data-save="${id}"]`)?.focus({ preventScroll: true }); return;
    }
    const quantity = event.target.closest('[data-change]');
    if (quantity) {
      const id = quantity.dataset.change;
      const delta = Number(quantity.dataset.delta);
      const updated = Math.min(99, (cart.get(id) || 0) + delta);
      if (updated <= 0) cart.delete(id); else cart.set(id, updated);
      renderCart();
      const replacement = $(`[data-change="${id}"][data-delta="${delta}"]`);
      (replacement || cartDialog.querySelector('[data-close]')).focus(); return;
    }
    if (event.target.closest('[data-cart]')) { openCart(); return; }
    if (event.target.closest('[data-member]')) { openMember(); return; }
    const close = event.target.closest('[data-close]');
    if (close) close.closest('dialog').close();
    const reorder = event.target.closest('[data-reorder]');
    if (reorder) {
      const order = memberOrders.find(order => order.id === reorder.dataset.reorder);
      let added = 0;
      for (const old of order.items) {
        const item = items.get(old.id);
        if (item?.available && item.price != null) { cart.set(item.id, old.quantity); added++; }
      }
      if (added) openCart();
      toast(added ? 'Available dishes added at today’s prices.' : 'These dishes are unavailable today.');
    }
  });
  for (const dialog of [cartDialog, memberDialog]) {
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      if (dialog === memberDialog) clearInterval(pollTimer);
      if (dialog === cartDialog && directPurchase) {
        cart = suspendedCart || new Map(); suspendedCart = null; directPurchase = false; renderCart();
      }
    });
  }
  $('#menu-search').addEventListener('input', () => { visibleLimit = 12; renderMenu(); });
  $('#favourites-only').addEventListener('change', () => { visibleLimit = 12; renderMenu(); });
  $('.category-filters').addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (button) { category = button.dataset.category; visibleLimit = 12; renderMenu(); }
  });
  $('#show-more').addEventListener('click', () => { visibleLimit += 12; renderMenu(); });
  $('#clear-filters').addEventListener('click', () => {
    category = 'all'; visibleLimit = 12; $('#menu-search').value = ''; $('#favourites-only').checked = false; renderMenu();
  });
  checkout.addEventListener('input', renderTotals);
  checkout.addEventListener('change', renderTotals);
  $('#copy-upi').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(catalog.settings.upiId); toast('UPI ID copied: ' + catalog.settings.upiId); }
    catch { toast('UPI ID: ' + catalog.settings.upiId); }
  });
  $('#upi-pay-button').addEventListener('click', event => {
    if (!validateCheckout() || !$('#upi-confirmed').checked) return;
    window.location.assign(upiPaymentUri(Number(event.currentTarget.dataset.amount)));
  });
  $('#tracking-form').addEventListener('submit', event => {
    event.preventDefault();
    const reference = event.currentTarget.elements.reference.value.trim().toUpperCase();
    if (!/^(?:VZH-[A-Z0-9]{6}-[A-Z0-9]{4}|VZ-[A-F0-9]{12})$/.test(reference)) {
      setError($('#tracking-error'), 'Enter the VZH reference shown in your order message.');
      event.currentTarget.elements.reference.focus(); return;
    }
    const message = `Hi Vazhiyidam, please update me on order ${reference}. Is it confirmed, preparing, ready or on the way?`;
    window.location.assign('https://wa.me/' + checkoutPhone() + '?text=' + encodeURIComponent(message));
  });
  checkout.addEventListener('submit', async event => {
    event.preventDefault();
    if (!validateCheckout()) return;
    const raw = Object.fromEntries(new FormData(checkout));
    if (githubPages) {
      window.location.assign('https://wa.me/' + checkoutPhone() + '?text=' + encodeURIComponent(listMessage()));
      return;
    }
    const button = $('#submit-order'); button.disabled = true; button.textContent = 'Saving your order…';
    try {
      await ensureMember();
      const order = { ...raw, rewards: Number(raw.rewards), items: [...cart].map(([id, quantity]) => ({ id, quantity })) };
      const key = requestKey(order);
      const result = await api('orders', { method: 'POST', body: JSON.stringify({ ...order, requestKey: key, expectedSubtotal: subtotal() }) });
      cart.clear(); renderCart();
      pendingAttempt = null;
      try { sessionStorage.removeItem('vzh-pending-order'); } catch { /* The saved order is available through My orders. */ }
      $('#cart-items').replaceChildren(); $('#cart-empty').hidden = true; checkout.hidden = true;
      $('#success-reference').textContent = result.order.reference;
      $('#order-success').hidden = false;
      cartDialog.scrollTop = 0;
      await refreshMember().catch(() => {});
    } catch (error) { setError($('#checkout-error'), error.message); }
    finally { button.disabled = false; button.textContent = 'Send order request'; }
  });
  $('#join-rewards').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true;
    try { await ensureMember(); await refreshMember(); setError($('#member-error'), ''); }
    catch (error) { setError($('#member-error'), error.message); }
    finally { button.disabled = false; }
  });
  $('#refresh-orders').addEventListener('click', async () => {
    try { await refreshMember(); setError($('#member-error'), ''); } catch (error) { setError($('#member-error'), error.message); }
  });
  $('#show-code').addEventListener('click', async () => {
    try {
      const result = await api('member/pass'); accessCode = result.accessCode;
      $('#member-code').textContent = accessCode; $('#member-code').hidden = false; $('#download-code').hidden = false;
    } catch (error) { setError($('#member-error'), error.message); }
  });
  $('#download-code').addEventListener('click', () => {
    const contents = 'Vazhiyidam private rewards card\n\nAccess code: ' + accessCode + '\n\nKeep this code private. Use Restore my card on ' + catalog.settings.siteUrl + ' to open your points and order history on another device.\n';
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'my-vazhiyidam-card.txt'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('#restore-form').addEventListener('submit', async event => {
    event.preventDefault(); const button = event.currentTarget.querySelector('button'); button.disabled = true;
    try {
      await api('member/restore', { method: 'POST', body: JSON.stringify({ accessCode: event.currentTarget.elements.accessCode.value.trim() }) });
      await refreshMember(); setError($('#member-error'), ''); event.target.reset(); toast('Your rewards card is restored.');
    } catch (error) { setError($('#member-error'), error.message); }
    finally { button.disabled = false; }
  });
  if (githubPages) {
    $('#razorpay-option').hidden = false;
    $('#checkout-form .checkout-rewards label').hidden = true;
    $('#submit-order').textContent = 'Send order request on WhatsApp';
    $('#member-intro').querySelector('button')?.setAttribute('hidden', '');
  } else {
    api('catalog').then(current => {
      catalog = current; items = new Map(current.items.map(item => [item.id, item]));
      cart = sanitizeCart([...cart]); renderMenu(); renderCart();
      for (const button of $$('#specials [data-add]')) {
        const item = items.get(button.dataset.add);
        if (!item?.available) { button.disabled = true; button.textContent = 'Unavailable'; }
        else if (item.price != null) button.parentElement.querySelector('.item-price').textContent = money(item.price);
      }
    }).catch(() => {});
    refreshMember().catch(() => {});
  }
}
window.addEventListener('vzh:payment-verified', async event => {
  try { await refreshMember(); toast('Payment verified for order ' + (event.detail?.reference || '') + '.'); }
  catch { toast('Payment was verified. Refresh My orders to see the update.'); }
});
start().catch(() => toast('The menu could not load. Please refresh or call +91 94473 41699.'));

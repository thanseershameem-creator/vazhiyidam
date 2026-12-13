// Table reservation request, share button, quick action bar state, and offline cache registration.
// Reservations are not stored on the server: the request opens WhatsApp with the details filled in.
const $ = selector => document.querySelector(selector);
let settings = { phone: '919447341699', hours: { openMinutes: 300, closeMinutes: 1380 } };
fetch('catalog.json').then(response => (response.ok ? response.json() : null))
  .then(data => { if (data?.settings) settings = data.settings; initReservations(); })
  .catch(() => initReservations());

const pad = value => String(value).padStart(2, '0');
const minutesToTime = minutes => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const todayInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const prettyDate = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function initReservations() {
  const form = $('#reserve-form');
  if (!form || form.dataset.ready) return;
  form.dataset.ready = 'true';
  const open = settings.hours.openMinutes;
  const lastSlot = settings.hours.closeMinutes - 60;
  form.elements.date.min = todayInIndia();
  form.elements.time.min = minutesToTime(open);
  form.elements.time.max = minutesToTime(lastSlot);
  const errorBox = $('#reserve-error');
  const showMessage = (message, tone) => { errorBox.textContent = message; errorBox.className = tone === 'note' ? 'form-note' : 'form-error'; errorBox.hidden = false; };
  const showError = message => showMessage(message, 'error');

  form.addEventListener('submit', event => {
    event.preventDefault();
    errorBox.hidden = true;
    const data = Object.fromEntries(new FormData(form));
    const name = data.name.trim();
    const phone = data.phone.replace(/[\s-]/g, '');
    if (name.length < 2) return showError('Please enter your name.');
    if (!/^(\+?91)?[6-9]\d{9}$/.test(phone)) return showError('Please enter a valid 10-digit mobile number.');
    if (!data.date || data.date < todayInIndia()) return showError('Please choose today or a later date.');
    const [hour, minute] = (data.time || '').split(':').map(Number);
    const minutes = hour * 60 + minute;
    if (!data.time || minutes < open || minutes > lastSlot) return showError(`Please choose a time between ${minutesToTime(open)} and ${minutesToTime(lastSlot)}.`);
    if (!data.guests) return showError('Please choose the number of guests.');
    const lines = [
      'Table reservation request',
      `Name: ${name}`,
      `Mobile: ${phone}`,
      `Date: ${prettyDate(data.date)}`,
      `Time: ${data.time}`,
      `Guests: ${data.guests}`,
    ];
    if (data.notes.trim()) lines.push(`Notes: ${data.notes.trim()}`);
    lines.push('', 'Please confirm the table.');
    const url = `https://wa.me/${settings.phone}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener');
    showMessage('Opening WhatsApp. If nothing opens, call us on +91 94473 41699.', 'note');
  });
}

// Share: native share sheet where available, otherwise copy the link.
function flash(button, text) {
  const original = button.textContent;
  button.textContent = text;
  setTimeout(() => { button.textContent = original; }, 2200);
}
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-share]');
  if (!button) return;
  const data = {
    title: 'Vazhiyidam Thattukada',
    text: 'Family restaurant in Chathanpara, Karavaram. Kerala meals, biriyani and takeaway.',
    url: location.origin + location.pathname,
  };
  try {
    if (navigator.share) { await navigator.share(data); return; }
    await navigator.clipboard.writeText(data.url);
    flash(button, 'Link copied');
  } catch (error) {
    if (error?.name !== 'AbortError') flash(button, 'Could not share');
  }
});

// Offline cache for repeat visits. Only same-origin GET requests for the static site are cached.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

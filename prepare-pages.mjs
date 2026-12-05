import fs from 'node:fs/promises';

const site = 'https://vazhiyidamthattukada.com';
const phone = '919746130041';
const maps = 'https://maps.app.goo.gl/Uk23KbwsMHsv68q28';
const read = path => fs.readFile(path, 'utf8');
const write = (path, value) => fs.writeFile(path, value, 'utf8');

let html = await read('public/index.html');
html = html
  .replaceAll('https://vazhiyidam.netlify.app', site)
  .replaceAll('https://maps.app.goo.gl/gd535LVsqp1yBQqEA', maps)
  .replaceAll('919447341699', phone)
  .replaceAll('+91 94473 41699', '+91 97461 30041')
  .replace('src="app.js"', 'src="static.js"')
  .replace('<a href="#rewards">Rewards</a>', '')
  .replace('<button type="button" class="text-button" data-member>My orders</button>', '')
  .replace('<a href="staff.html">Staff</a>', '')
  .replace('</head>', '<style>.rewards-section,.checkout-rewards,[data-member]{display:none!important}</style></head>');
await write('public/index.html', html);

const catalog = JSON.parse(await read('public/catalog.json'));
catalog.settings.phone = phone;
catalog.settings.secondPhone = phone;
catalog.settings.maps = maps;
catalog.settings.siteUrl = site;
await write('public/catalog.json', JSON.stringify(catalog));

let privacy = await read('public/privacy.html');
privacy = privacy.replaceAll('https://vazhiyidam.netlify.app', site)
  .replaceAll('919447341699', phone)
  .replaceAll('+91 94473 41699', '+91 97461 30041')
  .replace('We collect the name, phone number, order choices and notes you enter. Delivery requests also include your address. Restaurant staff use this information to confirm, prepare and fulfil your order, record payments and support you.',
    'When you choose to order, your details and basket are placed into a WhatsApp message addressed to the restaurant. The message is sent only if you tap Send in WhatsApp. This static website does not store order records on a server.')
  .replace('<h2>Your private rewards card</h2><p>A secure cookie connects this device to your rewards card and recent orders. Your private access code can restore that card on another device. Anyone with that code can open the card and order history, so keep it private. We store a hash of the access code.</p>', '')
  .replace('Your basket and favourite dishes are saved in your browser. Clearing browser storage removes those local preferences. Keep your access code if you want to restore your card afterwards.',
    'Your basket is saved in this browser. Clearing browser storage removes it.')
  .replace('Online card details are not collected by this website. Payment is confirmed by the restaurant.',
    'This static website does not process online payments. Confirm payment details directly with the restaurant.');
await write('public/privacy.html', privacy);

let qr = await read('scripts/make-qr.mjs');
qr = qr.replaceAll('https://vazhiyidam.netlify.app/#menu', site + '/#menu')
  .replaceAll('https://maps.app.goo.gl/gd535LVsqp1yBQqEA', maps)
  .replaceAll('https://wa.me/919447341699', 'https://wa.me/' + phone)
  .replaceAll('vazhiyidam.netlify.app', 'vazhiyidamthattukada.com');
await write('scripts/make-qr.mjs', qr);

await write('public/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
await write('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url><url><loc>${site}/privacy.html</loc></url></urlset>`);
await write('public/CNAME', 'vazhiyidamthattukada.com\n');
console.log('Prepared Vazhiyidam static GitHub Pages files.');

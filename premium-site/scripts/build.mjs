import fs from 'node:fs/promises';
import { settings } from '../server/api.mjs';
const catalog = JSON.parse(await fs.readFile(new URL('../server/catalog.json',import.meta.url)));
const e = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = price => '₹'+(price/100).toLocaleString('en-IN');
const fallbackImage = item => {
  if (item.image) return item.image;
  if (item.category === 'meals') return 'assets/kerala-meals.webp';
  if (item.category === 'biriyanis') return 'assets/chicken-biriyani.jpg';
  if (item.category === 'curries') return /chicken/i.test(item.name) ? 'assets/chicken-roast.jpg' : /fish/i.test(item.name) ? 'assets/fish-curry.jpg' : 'assets/beef-roast.jpg';
  if (item.category === 'fish') return 'assets/fish-fry.jpg';
  if (item.category === 'breakfast') return 'assets/puttu.jpg';
  if (item.category === 'evening') return /fish/i.test(item.name) ? 'assets/fish-curry.jpg' : 'assets/puttu.jpg';
  return 'assets/kerala-feast.webp';
};
const imageAlt = item => item.image && !item.illustrative ? `Photo of ${e(item.name)}` : `Illustrative photo for ${e(item.name)}`;
const action = item => item.price == null
  ? `<a class="text-link" href="https://wa.me/${settings.phone}?text=${encodeURIComponent('Hi Vazhiyidam, please confirm the price and availability of '+item.name+'.')}">Ask today’s price<span class="arrow-icon" aria-hidden="true"></span></a>`
  : `<span class="item-price">${money(item.price)}</span><span class="dish-actions"><button class="add-button" type="button" data-add="${item.id}" aria-label="Add ${e(item.name)} to order">Add <span aria-hidden="true">+</span></button><button class="buy-button" type="button" data-buy="${item.id}" aria-label="Buy one ${e(item.name)} now">Buy now</button></span>`;
const item = item => `<article class="menu-item" data-category="${item.category}" data-item="${item.id}">${item.image ? `<img class="menu-thumb" src="${e(item.image)}" alt="${item.illustrative ? 'Illustrative photo' : 'Photo'} of ${e(item.name)}" width="112" height="96" loading="lazy" decoding="async">` : `<div class="menu-thumb-placeholder menu-thumb-empty" role="img" aria-label="Photo coming soon for ${e(item.name)}"><span lang="ml">${e(item.ml)}</span><small>Photo coming soon</small></div>`}<div class="menu-copy"><div class="item-names"><h3>${e(item.name)}</h3><p lang="ml">${e(item.ml)}</p></div><p class="menu-description">${e(item.description)}</p><div class="item-actions">${action(item)}</div></div></article>`;
const featured = catalog.items.filter(item=>item.featured).slice(0,4);
const pricedItems = catalog.items.filter(item=>Number.isFinite(item.price)).map(item=>item.price);
const menuSchema = { '@type':'Menu',name:'Vazhiyidam menu',url:settings.siteUrl+'/#menu',hasMenuSection:catalog.categories.map(section=>({ '@type':'MenuSection',name:section.name,hasMenuItem:catalog.items.filter(item=>item.category===section.id).map(item=>({ '@type':'MenuItem',name:item.name,description:item.description,...(item.price == null ? {} : { offers:{ '@type':'Offer',price:(item.price/100).toFixed(2),priceCurrency:'INR' } }) })) })) };
const schema = { '@context':'https://schema.org','@type':'Restaurant',name:settings.name,url:settings.siteUrl,image:settings.siteUrl+'/assets/kerala-feast.webp',telephone:'+'+settings.phone,servesCuisine:['Kerala','South Indian','Indian','Seafood','Biriyani'],priceRange:`₹${Math.min(...pricedItems)/100}–₹${Math.max(...pricedItems)/100}`,currenciesAccepted:'INR',paymentAccepted:'Cash, UPI',areaServed:['Chathanpara','Karavaram','Kerala'],address:{'@type':'PostalAddress',streetAddress:'Chathanpara, near KTCT Hospital',addressLocality:'Karavaram',addressRegion:'Kerala',addressCountry:'IN'},openingHours:'Mo-Su 05:00-23:00',hasMap:settings.maps,hasMenu:menuSchema,sameAs:[settings.instagram,settings.facebook,settings.threads] };
const template=await fs.readFile(new URL('./page.html',import.meta.url),'utf8');
const rendered=template.replaceAll('<!--SCHEMA-->',JSON.stringify(schema).replaceAll('<','\\u003c')).replaceAll('<!--FILTERS-->',catalog.categories.map(c=>`<button type="button" data-category="${c.id}" aria-pressed="false">${e(c.name)}</button>`).join('')).replaceAll('<!--MENU-->',catalog.items.map(item).join('\n')).replaceAll('<!--FEATURED-->',featured.map(item=>`<article class="feature-card"><div class="feature-image">${item.image ? `<img src="${e(item.image)}" alt="Photo of ${e(item.name)}" width="420" height="310" loading="lazy" decoding="async">` : `<div class="menu-thumb-placeholder feature-placeholder" role="img" aria-label="Photo needed for ${e(item.name)}"><span lang="ml">${e(item.ml)}</span><small>Photo needed</small></div>`}</div><div class="feature-content"><p class="eyebrow">${e(catalog.categories.find(c=>c.id===item.category)?.name || 'Our favourites')}</p><h3>${e(item.name)}</h3><p lang="ml">${e(item.ml)}</p><div class="feature-actions">${action(item)}</div></div></article>`).join('\n'));
await fs.writeFile(new URL('../public/index.html',import.meta.url),rendered);
await fs.writeFile(new URL('../public/catalog.json',import.meta.url),JSON.stringify({...catalog,settings}));
await fs.writeFile(new URL('../public/robots.txt',import.meta.url),`User-agent: *\nAllow: /\nDisallow: /staff.html\nDisallow: /api/\nSitemap: ${settings.siteUrl}/sitemap.xml\n`);
await fs.writeFile(new URL('../public/sitemap.xml',import.meta.url),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${settings.siteUrl}/</loc></url><url><loc>${settings.siteUrl}/privacy.html</loc></url></urlset>`);
console.log('Built restaurant page, complete crawlable menu, catalog, structured data and sitemap.');

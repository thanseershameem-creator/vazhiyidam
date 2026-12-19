import fs from 'node:fs/promises';
import { settings } from '../server/api.mjs';
const catalog = JSON.parse(await fs.readFile(new URL('../server/catalog.json',import.meta.url)));
const e = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Responsive images: every dish photo has WebP variants in public/assets/img (see scripts/optimize-images.py).
import { readdirSync, existsSync } from 'node:fs';
const imgDirUrl = new URL('../public/assets/img/', import.meta.url);
const variants = new Map();
if (existsSync(imgDirUrl)) for (const file of readdirSync(imgDirUrl)) {
  const m = file.match(/^(.+)-(\d+)\.webp$/);
  if (!m) continue;
  if (!variants.has(m[1])) variants.set(m[1], []);
  variants.get(m[1]).push([Number(m[2]), file]);
}
const sizesFor = cls => /menu-thumb/.test(cls) ? '112px' : /feature-image|feature-thumb/.test(cls) ? '(min-width: 900px) 420px, 90vw' : /hero-photo/.test(cls) ? '100vw' : '(min-width: 900px) 50vw, 100vw';
const upgradeImages = html => html.replace(/<img\b([^>]*?)\bsrc="(assets\/([^"\/]+?)\.(?:jpg|jpeg|png|webp))"([^>]*)>/g, (tag, before, src, stem, after) => {
  if (/\bsrcset=/.test(before + after)) return tag;
  const list = variants.get(stem);
  if (!list) return tag;
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  const chosen = sorted.find(([w]) => w >= 480) ?? sorted.at(-1);
  const cls = (before.match(/\bclass="([^"]*)"/) || [, ''])[1];
  const srcset = sorted.map(([w, f]) => `assets/img/${f} ${w}w`).join(', ');
  return `<img${before}src="assets/img/${chosen[1]}" srcset="${srcset}" sizes="${sizesFor(cls)}"${after}>`;
});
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
const schema = { '@context':'https://schema.org','@type':'Restaurant',name:settings.name,alternateName:['Vazhiyidam Thattukada','Vazhiyidam Restaurant','Vazhiyidham Thattukada','Vazhiyidom Thattukada'],description:'Family restaurant in Chathanpara, Karavaram, Kerala, near KTCT Hospital, serving Kerala meals, biriyani, porotta, beef and fish fry. Dine-in, takeaway and table reservations.',url:settings.siteUrl,logo:settings.siteUrl+'/assets/logo.webp',image:settings.siteUrl+'/assets/kerala-feast.webp',telephone:'+'+settings.phone,servesCuisine:['Kerala','South Indian','Indian','Seafood','Biriyani'],priceRange:`₹${Math.min(...pricedItems)/100}–₹${Math.max(...pricedItems)/100}`,currenciesAccepted:'INR',paymentAccepted:'Cash, UPI',areaServed:['Chathanpara','Karavaram','Kerala'],address:{'@type':'PostalAddress',streetAddress:'Chathanpara, near KTCT Hospital',addressLocality:'Karavaram',addressRegion:'Kerala',postalCode:'695605',addressCountry:'IN'},openingHours:'Mo-Su 05:00-23:00',hasMap:settings.maps,hasMenu:menuSchema,acceptsReservations:true,amenityFeature:[{'@type':'LocationFeatureSpecification',name:'Family seating',value:true},{'@type':'LocationFeatureSpecification',name:'Car parking',value:true},{'@type':'LocationFeatureSpecification',name:'Takeaway',value:true}],sameAs:[settings.instagram,settings.facebook,settings.threads] };
const template=await fs.readFile(new URL('./page.html',import.meta.url),'utf8');
// FAQPage structured data is generated from the visible FAQ so the markup always matches the page text.
const plainText = html => html.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
const faqBlock = (template.match(/<section class="section faq-section"[\s\S]*?<\/section>/) || [''])[0];
const faqEntries = [...faqBlock.matchAll(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map(([, question, answer]) => ({ '@type':'Question', name: plainText(question), acceptedAnswer: { '@type':'Answer', text: plainText(answer) } }));
const faqSchema = { '@context':'https://schema.org','@type':'FAQPage',mainEntity:faqEntries };
const partnerLinks=Object.entries({Swiggy:settings.deliveryPartners?.swiggy,Zomato:settings.deliveryPartners?.zomato}).filter(([,url])=>/^https:\/\//.test(url||'')).map(([name,url])=>`<a href="${e(url)}" rel="noopener" target="_blank">${name}</a>`).join(' · ');
const partnerMarkup=partnerLinks?`<p class="delivery-partners">Or order delivery on ${partnerLinks}</p>`:'';
const rendered=template.replaceAll('<!--PARTNERS-->',partnerMarkup).replaceAll('<!--SCHEMA-->',JSON.stringify(schema).replaceAll('<','\\u003c')).replaceAll('<!--FAQSCHEMA-->',JSON.stringify(faqSchema).replaceAll('<','\\u003c')).replaceAll('<!--FILTERS-->',catalog.categories.map(c=>`<button type="button" data-category="${c.id}" aria-pressed="false">${e(c.name)}</button>`).join('')).replaceAll('<!--MENU-->',catalog.items.map(item).join('\n')).replaceAll('<!--FEATURED-->',featured.map(item=>`<article class="feature-card"><div class="feature-image">${item.image ? `<img src="${e(item.image)}" alt="Photo of ${e(item.name)}" width="420" height="310" loading="lazy" decoding="async">` : `<div class="menu-thumb-placeholder feature-placeholder" role="img" aria-label="Photo needed for ${e(item.name)}"><span lang="ml">${e(item.ml)}</span><small>Photo needed</small></div>`}</div><div class="feature-content"><p class="eyebrow">${e(catalog.categories.find(c=>c.id===item.category)?.name || 'Our favourites')}</p><h3>${e(item.name)}</h3><p lang="ml">${e(item.ml)}</p><div class="feature-actions">${action(item)}</div></div></article>`).join('\n'));
// One combined stylesheet for the home page: base styles, then the luxury layer, in the same order as before.
const siteCss=(await fs.readFile(new URL('../public/styles.css',import.meta.url),'utf8'))+'\n'+(await fs.readFile(new URL('../public/modern.css',import.meta.url),'utf8'));
await fs.writeFile(new URL('../public/site.css',import.meta.url),siteCss);
// Inline the homepage stylesheets so the first paint needs no separate CSS download.
// Font URLs are relative to assets/fonts/, so they are rewritten to resolve from the site root.
const fontsCss=(await fs.readFile(new URL('../public/assets/fonts/fonts.css',import.meta.url),'utf8')).replace(/url\((['"]?)(?!data:|https?:|\/)/g,'url($1assets/fonts/');
const inlineStyle=css=>{ if(css.includes('</style')) throw new Error('stylesheet contains </style'); return `<style>${css}</style>`; };
const inlined=rendered.replace('<link rel="stylesheet" href="assets/fonts/fonts.css">',()=>inlineStyle(fontsCss)).replace('<link rel="stylesheet" href="site.css">',()=>inlineStyle(siteCss));
if(/<link rel="stylesheet" href="(site\.css|assets\/fonts\/fonts\.css)">/.test(inlined)) throw new Error('a stylesheet link was not inlined');
await fs.writeFile(new URL('../public/index.html',import.meta.url),upgradeImages(inlined));
await fs.writeFile(new URL('../public/catalog.json',import.meta.url),JSON.stringify({...catalog,settings}));
await fs.writeFile(new URL('../public/robots.txt',import.meta.url),`User-agent: *\nAllow: /\nDisallow: /staff.html\nDisallow: /api/\nSitemap: ${settings.siteUrl}/sitemap.xml\n`);
const today=new Date().toISOString().slice(0,10);
await fs.writeFile(new URL('../public/sitemap.xml',import.meta.url),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>${settings.siteUrl}/</loc><lastmod>${today}</lastmod><image:image><image:loc>${settings.siteUrl}/assets/kerala-feast.webp</image:loc><image:title>Kerala feast at Vazhiyidam Thattukada &amp; Restaurant</image:title></image:image><image:image><image:loc>${settings.siteUrl}/assets/logo.webp</image:loc><image:title>Vazhiyidam Thattukada &amp; Restaurant logo</image:title></image:image></url><url><loc>${settings.siteUrl}/privacy.html</loc><lastmod>${today}</lastmod></url></urlset>`);
console.log('Built restaurant page, complete crawlable menu, catalog, structured data and sitemap.');

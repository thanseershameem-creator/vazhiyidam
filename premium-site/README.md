# Vazhiyidam premium website

Premium, responsive restaurant menu for Vazhiyidam Thattukada & Restaurant in Chathanpara, Kerala. The supplied restaurant logo and food photography are included, with English and Malayalam menu labels, searchable dishes, a shopping basket, QR cards, map links, social links and search metadata.

## GitHub Pages

The default branch deploys through the GitHub Actions workflow at `.github/workflows/jekyll-gh-pages.yml`. It builds this project with Node.js 24, prepares `pages-site/`, then publishes that static directory to GitHub Pages. The build writes the `vazhiyidamthattukada.com` CNAME into the published site.

Customers can build a basket and send the order to WhatsApp at +91 94473 41699, where staff confirm availability, delivery area, total and preparation time. After staff confirm the order, customers can open a UPI app with the amount filled in or scan the Vazhiyidam UPI QR ('s46902450@okaxis'). The GitHub Pages checkout also embeds the Razorpay Payment Button configured in the merchant dashboard. Its amount is fixed by that button, so customers must check that it matches the restaurant-approved total. GitHub Pages cannot receive a verified payment callback; staff verify Razorpay or UPI receipt before preparation. Delivery is free within 5 km on food orders of ₹200 or more; pickup is available for smaller orders.

The Track order section sends the order reference to WhatsApp and requests a manual status update. It does not provide live GPS tracking.

This GitHub Pages edition is static. It cannot verify UPI transfers automatically or keep private online customer accounts, live order histories, staff dashboards or a database. UPI payment authorization happens in the customer's UPI app, and the restaurant checks the payment reference. The rewards section explains the programme (10 points per ₹100 paid; 100 points = ₹50 off), and staff confirm points after payment through WhatsApp. It does not store balances on the website.

## Confirmed menu rules

- Kizhi Biriyani costs ₹130.
- Fish specials and Porotta & Beef use price enquiries until the restaurant sets their prices.
- The restaurant confirms delivery addresses and timing before accepting a delivery request.
- Points are earned for paid food after discounts; delivery charges do not earn points.

## Build locally

Use Node.js 24 or newer:

```sh
npm ci
npm run build:pages
```

The full server source is kept under `server/` and `netlify/` for local development and reference. GitHub Pages publishes only static files and does not run that API or database. The Pages build removes the staff dashboard from its public output.

## Website assets

- `public/` contains the responsive site, supplied food images, fonts, QR images and print-ready QR card PDF.
- `scripts/` builds the crawlable menu and search metadata, generates QR assets, and prepares the GitHub Pages output.
- `server/`, `netlify/` and `tests/` contain the optional server-backed ordering implementation; those files are not published by GitHub Pages.

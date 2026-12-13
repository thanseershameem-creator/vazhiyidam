# Vazhiyidam premium website

Premium, responsive restaurant menu for Vazhiyidam Thattukada & Restaurant in Chathanpara, Kerala. The supplied restaurant logo and food photography are included, with English and Malayalam menu labels, searchable dishes, a shopping basket, QR cards, map links, social links and search metadata.

## Vercel production website

The full ordering service runs on Vercel. Set the project root to `premium-site`; the build command is `npm run build` and the output directory is `public`. The API function lives in `api/[...route].mjs`.

Connect a Neon PostgreSQL database and add these Vercel environment variables for Production and Preview:
- `DATABASE_URL`: Neon pooled connection string.
- `RAZORPAY_KEY_ID`: Razorpay API key ID (start with Test Mode).
- `RAZORPAY_KEY_SECRET`: Razorpay API secret; never put this in browser code.
- `RAZORPAY_WEBHOOK_SECRET`: webhook signing secret. Configure a Razorpay webhook for `payment.captured` at `/api/payment/webhook` after the domain is connected.
- `STAFF_PASSWORD`: a private password with at least 16 random characters.

The database schema is initialized automatically and retains customer rewards cards, order history, item snapshots, payment state and staff updates. The staff dashboard is available at `/staff.html`. Keep the password private and share it only with authorised restaurant staff.

Customers choose Razorpay when placing an order request. The restaurant first accepts the order in the staff dashboard; the customer then opens My orders and selects Pay securely with Razorpay. The server creates the Razorpay order, verifies the payment signature, checks the payment and amount directly against Razorpay, captures an authorised payment when needed, and only then marks the order paid and credits loyalty points. Unpaid orders remain visible in the staff queue. Do not manually mark an online payment as received unless it has been checked in the Razorpay dashboard.

Add `vazhiyidamthattukada.com` and `www.vazhiyidamthattukada.com` to the Vercel project Domains page and follow the DNS instructions shown there. Do not change the existing live DNS until the Vercel preview build and payment tests pass.

## GitHub Pages fallback

GitHub Pages remains a static menu and WhatsApp order-request fallback. It cannot run the API, persistent customer accounts, online order history or server-side Razorpay verification. The Pages workflow builds the static menu from this same source repository.

## Confirmed menu rules

- Kizhi Biriyani costs ₹130.
- Fish specials and Porotta & Beef use price enquiries until the restaurant sets their prices.
- The restaurant confirms delivery addresses and timing before accepting a delivery request.
- Points are earned for paid food after discounts; delivery charges do not earn points.

## Build locally

Use Node.js 24 or newer:

```sh
npm install
npm run build:pages
```

The full server source is kept under `server/` and `netlify/` for local development and reference. GitHub Pages publishes only static files and does not run that API or database. The Pages build removes the staff dashboard from its public output.

## Website assets

- `public/` contains the responsive site, supplied food images, fonts, QR images and print-ready QR card PDF.
- `scripts/` builds the crawlable menu and search metadata, generates QR assets, and prepares the GitHub Pages output.
- `server/`, `netlify/` and `tests/` contain the optional server-backed ordering implementation; those files are not published by GitHub Pages.

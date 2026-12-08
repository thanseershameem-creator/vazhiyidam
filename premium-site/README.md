# Vazhiyidam premium website

A responsive restaurant site with a real order API, private customer rewards cards, staff order handling, and print-ready QR cards. The supplied ZIP's restaurant logo and food photos are used for the hero and menu. JPEG source images are served with `.jpg` extensions to preserve correct browser content types.

## Confirmed business rules

- Kizhi Biriyani costs ₹130.
- Free delivery within 5 km on a food subtotal of ₹200 or more. Smaller orders support pickup.
- Staff verify the delivery address before accepting a delivery request.
- One whole loyalty point per ₹10 paid for food after discounts. Delivery charges earn no points.
- Every 100 points provides ₹50 off a later bill. Reward points are reserved when an order is saved and returned if an unpaid order is cancelled.
- Points are credited once, after staff verify payment. The staff-entered timing appears in the customer's order view.
- Fish specials and Porotta & Beef use price enquiries until the restaurant sets their prices in the staff dashboard. Other prices come from the existing published menu.

## Run locally

Use Node.js 24 or newer.

```sh
npm ci
npm run build
```

Set `STAFF_PASSWORD` to a private password of at least 12 characters in the process environment, then run `npm start`. The site opens at `http://localhost:4173`, and the staff dashboard is at `/staff.html`. Orders and points are saved in `.data/orders.sqlite`. That directory is private local data and is excluded from the download package and source control.

`npm test` exercises prices, delivery minimums, private cards, staff access, duplicate retries, points credits, concurrent reward reservations, cancellations, price changes and a 100-request local concurrency check.

## GitHub and hosting

When this project is added under `premium-site/` in the existing GitHub repository, connect that directory to Netlify as the site base directory. Set the build command to `npm run build` and the publish directory to `public`. GitHub Pages can host static files only and will not run this project's order API, staff tools, or database.

## Publish to the existing Netlify site

The package contains source, Functions and database migrations. Uploading only `public/` publishes the design while leaving the order API unavailable. Use a Netlify build from the complete project for working server features.

1. Connect the repository to the existing Netlify project `vazhiyidam`, site ID `6fc6cb44-d78a-43be-a661-2b9fed7a3d61`, and set the base directory to `premium-site`.
2. Set `STAFF_PASSWORD` in the Netlify environment with the Functions scope. Keep it private. Changing it invalidates existing staff sessions.
3. Use `npm run build` as the build command and `public` as the publish directory. `netlify.toml` already specifies both.
4. Netlify Database uses `@netlify/database` and the migrations in `netlify/database/migrations/`. Complete Netlify's database provisioning if the project prompts for it. Credentials stay in Netlify's runtime environment.
5. Build and deploy, then verify `/api/status`, a customer order, staff acceptance, payment confirmation, and the resulting customer points on the live site before opening ordering to customers.

For the CLI, authenticate in your own Netlify account, link the existing site, and run `netlify deploy --build --prod`. Linking creates a local `.netlify` directory, which is already in `.gitignore`.

The connected tools used for this build could inspect the existing manual deployment and project settings. They did not provide a code-upload or deployment action. This premium version has therefore not been published by the assistant.

## Daily restaurant use

Keep `/staff.html` open during service. The active queue refreshes every four seconds while the staff member is not editing an order. Accept the request, verify the delivery area if applicable, enter timing, and update preparation and fulfilment status. Verify cash or UPI payment before marking it received. Complete the order after fulfilment. Customer order history refreshes while open.

On the Menu & availability tab, change prices and mark sold-out dishes unavailable. New orders use current server prices. Saved receipts retain their original prices. Staff updates use version checks to avoid overwriting another team member's change.

Customer cards are opened by a private cookie or saved access code. Customers can download their access code and restore the card on another device. Treat the code as a private credential.

Payments use cash or UPI after restaurant confirmation. Restaurant staff arrange delivery and update delivery status manually.

## Included files

- `public/` holds the website, staff interface, supplied restaurant food images, local fonts, SEO files and modern QR assets.
- `server/` holds order, staff, loyalty, pricing and persistence logic. SQLite is used locally and managed Postgres on Netlify.
- `netlify/` holds the production Function and database migration.
- `scripts/` rebuilds the crawlable menu, metadata, QR SVG/PNG files and A4 vector QR PDF.
- `tests/` holds the backend regression checks.

The local 100-request benchmark is evidence about this build on the development machine. Production response times depend on hosting, database capacity, network conditions and restaurant workload.

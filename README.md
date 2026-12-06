# Vazhiyidam Thattukada & Restaurant: website (v2)

Static website for Chathanpara, Karavaram, Kerala. No server, no card or UPI payments. Orders are sent to the restaurant on WhatsApp, and staff confirm the price, timing and delivery charge.

## Deploy to GitHub Pages
1. Upload the contents of this folder to the repository root: `index.html`, `assets/` and `.nojekyll`.
2. Commit to `main`.
3. In **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.

## What changed in v2
- Unverified prices are removed. Every dish shows "Ask price" until the restaurant confirms its prices.
- Dishes can still be added to the order. They appear as "Price to confirm" in the cart and in the WhatsApp message, and are excluded from the food subtotal.
- Fixed a display bug where unpriced dishes showed ₹0.
- Added canonical URL, `og:url`, and schema.org Restaurant data (name, phone, address, Facebook and Instagram).
- Added a no-JavaScript fallback with call and WhatsApp links.
- Checkout has two WhatsApp order buttons, one for each number (+91 97461 30041 and +91 94473 41699). Each sends the same order.
- Delivery: free on food subtotals of ₹200 or more within 5 km. Below ₹200 the fee is ₹20. Pickup has no charge. Beyond 5 km the charge is confirmed on WhatsApp.
- The menu notes that dish photos are illustrative.
- Keeps the header "Your order" button on one line on phones.

## Setting prices later
In `index.html`, find the `MENU` list and replace `price:null` with the price in INR for that dish, for example `price:120`. Prices are shown as ₹ and count toward the subtotal and free-delivery threshold.

## Settings to confirm before launch
- **WhatsApp order numbers:** `WA` (`919746130041`) and `WA2` (`919447341699`) are set in the script. Confirm both accept orders.
- **Delivery fee:** ₹20 is set as `DELIVERY_FEE` in the script. Change it there if the rate changes.
- **Canonical URL:** set to `https://vazhiyidamthattukada.com/`. Change it if the site is published elsewhere.
- **Hours, location, menu, and contact details:** confirm before publishing.
- **Food photos:** the images are illustrative, not photos of the restaurant's dishes. Replace them with the restaurant's own photos for accurate product representation.

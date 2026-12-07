VAZHIYIDAM — ONLINE ORDERING WEBSITE (Modern redesign)

Deploy this folder to your static host (e.g. Netlify Drop). index.html is the entry point.
The menu and cart work in the browser. WhatsApp opens a prefilled order request; the customer must tap Send.
Restaurant staff confirm and handle orders in WhatsApp. This is not a server-based order or payment system.

WHAT'S NEW IN THIS VERSION
- Cleaner modern UI with refined green/gold/cream palette
- Glass-style sticky header with backdrop blur
- Slide-over cart drawer (desktop & mobile)
- Sticky mobile bottom bar for quick cart access
- Live open/closed status based on IST hours
- Pill-style category filters and rounded search
- Softer cards, better spacing, improved touch targets
- Quantity steppers in cart
- Same WhatsApp ordering flow and menu-config.js

OWNER SETUP
1. Edit menu-config.js: set each item price to a number in INR (or leave null for price to confirm), and available to true/false. Keep item IDs unchanged. The WhatsApp number is 919447341699; verify it accepts orders.
2. Confirm map link, social links, opening hours, menu, pickup and delivery policy. Delivery estimates: ₹20 up to 2 km, ₹30 above 2–3 km, ₹40 above 3–5 km, ₹60 above 5–7 km, above 7 km quote; minimum food subtotal ₹150; free within 2 km on orders ₹499+. Edit delivery policy in menu-config.js and matching visible policy text in index.html if changed.
3. Confirm the domain and add the canonical URL and social sharing image URLs.
4. For integrated payments, live inventory, central order dashboard, automatic notifications and real-time tracking, connect a secure backend and a verified payment provider; none are simulated here.
5. Images are illustrative. Replace with original photos if desired.

Privacy: cart IDs and quantities only are saved in localStorage. Customer details remain in the form and are not stored by this static site. They are included in the WhatsApp URL when the user requests an order.

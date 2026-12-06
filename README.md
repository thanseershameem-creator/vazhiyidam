# Vazhiyidam Thattukada & Restaurant

Static restaurant website for Chathanpara, Karavaram, Kerala, India.

## Features
- Responsive menu with category filters and search
- Food photography and restaurant location/contact details
- WhatsApp item enquiries and order-request flow
- Cart interface ready to activate when confirmed prices are added

## Publish with GitHub Pages
1. Upload the **contents** of this folder to the repository root (do not upload the outer `vazhiyidam_site` folder itself).
2. Commit to the `main` branch.
3. Open **Settings → Pages** and choose **GitHub Actions** under Build and deployment.
4. Open **Actions** and wait for **Deploy Vazhiyidam to GitHub Pages** to complete.

## Prices and ordering
All item prices are set to `null` and display as “Ask price” until the restaurant confirms its current menu prices. In `index.html`, replace a menu item's `price:null` with a confirmed number in INR to enable its cart controls and checkout total.

The website does not collect online card/UPI payments or store orders on a server. WhatsApp opens an order/enquiry message; the customer must press Send and the restaurant must confirm availability, price, delivery charges and timing.

Before launch, verify the phone number, menu, prices, opening hours, location and QR codes.

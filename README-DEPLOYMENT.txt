# Vazhiyidam GitHub Pages deployment overlay

Copy the files in this package into the matching paths in your existing repository, replacing `.github/workflows/static.yml` if prompted.

The workflow deploys the existing `public/` website to GitHub Pages. It preserves the existing menu, imagery, fonts, QR artwork and styles, while switching the front end to WhatsApp-based ordering. Staff dashboard and server-only backend assets are excluded from the public Pages artifact.

Static deployment limitations:
- Orders are composed in WhatsApp; the customer must tap Send.
- No server-side order database or staff order queue.
- No customer rewards accounts/order history.
- No online card/UPI payment processing.

After adding the files:
1. In GitHub repository Settings → Pages, choose **GitHub Actions** as the deployment source.
2. Commit/push the files to `main`.
3. Open Actions and wait for **Deploy Vazhiyidam to GitHub Pages** to succeed.
4. Configure the Hostinger DNS records for GitHub Pages and wait for DNS verification.
5. In Settings → Pages, confirm the custom domain and enable Enforce HTTPS when available.

Custom domain: vazhiyidamthattukada.com
WhatsApp: +91 97461 30041

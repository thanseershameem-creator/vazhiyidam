VAZHIYIDAM — GITHUB PAGES VERSION
=================================

This folder is the GitHub Pages version of your Vazhiyidam website.
It is a static website; no Netlify account is required.

PUBLISH USING GITHUB (ANDROID OR COMPUTER)
1. Sign in at https://github.com/ and create a new repository.
   Suggested repository name: vazhiyidam
2. Set the repository visibility to Public.
3. Upload ALL files and folders from this package to the repository root.
   Important: upload the .github folder and .nojekyll file too.
4. Commit the files to the main branch.
5. Open the repository → Settings → Pages.
6. Under Build and deployment, choose "GitHub Actions".
7. Open the Actions tab and wait for "Deploy Vazhiyidam website to GitHub Pages" to finish successfully.
8. Open the published URL shown in Settings → Pages.

The included GitHub Actions workflow automatically publishes every new commit
pushed to the main branch. You do not need to run a build command.

MENU UPDATES
- Edit menu-config.js.
- Set an item's price to a number in INR, or keep null to display "Ask price".
- Set available:false to hide an item temporarily.
- Keep item IDs unchanged.

IMPORTANT
- This is a static GitHub Pages website. Cart data is stored in each visitor's
  browser. WhatsApp opens with the order message; the customer must tap Send.
- No online payment, server-side order storage, admin dashboard, or live stock
  management is included.
- After publishing, send the final GitHub Pages URL so the canonical URL,
  sitemap.xml and robots.txt can be set correctly for search engines.
- Verify the phone number, menu, prices, opening hours, location and WhatsApp
  ordering on a mobile phone before launch.

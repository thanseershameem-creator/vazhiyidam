# Vazhiyidam Thattukada & Restaurant

Static site → **https://vazhiyidamthattukada.com/**

Food photos are at the **repository root**. `index.html` loads them with root-relative paths (`./dish.webp`) so GitHub Pages and the custom domain resolve correctly.

## Deploy
1. Commit & push `index.html` (and any new `.webp` files) to `main`
2. Wait for GitHub Pages deploy
3. Hard-refresh the live site (Ctrl/Cmd+Shift+R)
4. DevTools → Network → Img → every food photo should be **200**

## Image paths
`FOOD_IMAGES` maps menu item IDs → filenames. `media()` builds:

```js
const imageUrl = './' + encodeURI(file);
```

Do **not** prefix with `assets/` unless you move the files into an `assets/` folder.

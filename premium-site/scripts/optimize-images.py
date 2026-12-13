"""Create responsive WebP variants for dish photos and the hero.

Run from premium-site/: python3 scripts/optimize-images.py
Writes public/assets/img/<name>-<width>.webp. Originals are kept.
Requires Pillow (pip install pillow).
"""
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "public" / "assets"
OUT = ASSETS / "img"
WIDTHS = [240, 480, 960]
EXTRA = {"kerala-feast.webp": [1500]}  # hero needs a larger size for large screens
SKIP_PREFIXES = ("icon-", "logo", "og-share", "qr-")
SKIP_NAMES = {"logo.webp"}

def sources():
    for path in sorted(ASSETS.iterdir()):
        if path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        if path.name.startswith(SKIP_PREFIXES) or path.name in SKIP_NAMES:
            continue
        yield path

def main():
    OUT.mkdir(exist_ok=True)
    written = 0
    for path in sources():
        im = Image.open(path).convert("RGB")
        widths = sorted(set(WIDTHS + EXTRA.get(path.name, [])))
        sizes = [w for w in widths if w < im.width] + [im.width]
        for width in sizes:
            h = round(im.height * width / im.width)
            quality = 74 if path.name == "kerala-feast.webp" else 80
            im.resize((width, h), Image.LANCZOS).save(
                OUT / f"{path.stem}-{width}.webp", "WEBP", quality=quality, method=6)
            written += 1
            if width == im.width:
                break
    print(f"wrote {written} variants to {OUT}")

if __name__ == "__main__":
    main()

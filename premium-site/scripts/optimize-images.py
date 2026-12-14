"""Create responsive WebP variants for dish photos and the hero.

Run from premium-site/: python3 scripts/optimize-images.py
Writes public/assets/img/<name>-<width>.webp. Originals are kept.
Requires Pillow (pip install pillow).
"""
from pathlib import Path
from PIL import Image, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / "public" / "assets"
OUT = ASSETS / "img"
WIDTHS = [240, 480, 960]
UPSCALE_TO = 960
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
        # Main dish photos (500 px and wider) also get an upscaled 960 px version, sharpened,
        # so large and high-density screens get a crisper image. Upscaling adds no real detail.
        upscale = im.width >= 500 and im.width < UPSCALE_TO and path.name != "kerala-feast.webp"
        if upscale:
            sizes = sizes + [UPSCALE_TO]
        for width in sizes:
            h = round(im.height * width / im.width)
            quality = 74 if path.name == "kerala-feast.webp" else 80
            out = im
            if width > im.width:
                out = im.resize((width, h), Image.LANCZOS).filter(
                    ImageFilter.UnsharpMask(radius=1.2, percent=55, threshold=2))
            else:
                out = im.resize((width, h), Image.LANCZOS)
            out.save(OUT / f"{path.stem}-{width}.webp", "WEBP", quality=quality, method=6)
            written += 1
            if width == im.width and not upscale:
                break
    print(f"wrote {written} variants to {OUT}")

if __name__ == "__main__":
    main()

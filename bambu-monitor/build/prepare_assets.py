"""Generate Votech 3D desktop icons and Inno Setup wizard artwork from public/votech3d-logo-icon.png."""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont


REPO_ROOT = Path(__file__).resolve().parents[2]
SOURCE_LOGO = REPO_ROOT / "public" / "votech3d-logo-icon.png"
ASSETS_DIR = Path(__file__).resolve().parents[1] / "assets"


def _crop_outer_white(img: Image.Image) -> Image.Image:
    rgb = img.convert("RGB")
    bg = Image.new("RGB", rgb.size, (255, 255, 255))
    diff = ImageChops.difference(rgb, bg)
    # Ignore near-white anti-aliasing noise
    mask = diff.convert("L").point(lambda p: 255 if p > 14 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img.convert("RGBA")

    left, top, right, bottom = bbox
    width = right - left
    height = bottom - top
    pad = max(4, int(max(width, height) * 0.03))
    crop_box = (
        max(0, left - pad),
        max(0, top - pad),
        min(img.width, right + pad),
        min(img.height, bottom + pad),
    )
    cropped = img.convert("RGBA").crop(crop_box)

    # Make pure white outer corners transparent while preserving light-blue inner card
    w, h = cropped.size
    for seed in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        r, g, b, _a = cropped.getpixel(seed)
        if min(r, g, b) >= 242:
            ImageDraw.floodfill(cropped, seed, (255, 255, 255, 0), thresh=14)

    # Fit cleanly inside a square canvas
    side = max(cropped.size)
    square = Image.new("RGBA", (side, side), (255, 255, 255, 0))
    square.paste(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2), cropped)
    return square


def _load_font(size: int, bold: bool = False) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    candidates = (
        ["segoeuib.ttf", "leelawdb.ttf", "tahomabd.ttf"]
        if bold
        else ["segoeui.ttf", "leelawui.ttf", "tahoma.ttf"]
    )
    for name in candidates:
        for base in (Path("C:/Windows/Fonts"), Path(".")):
            font_path = base / name
            if font_path.exists():
                try:
                    return ImageFont.truetype(str(font_path), size=size)
                except OSError:
                    continue
    return ImageFont.load_default()


def _build_wizard_banner(icon_rgba: Image.Image) -> Image.Image:
    width, height = 164, 314
    banner = Image.new("RGB", (width, height), (239, 246, 255))
    draw = ImageDraw.Draw(banner)

    # Smooth Votech 3D vertical light-blue gradient
    for y in range(height):
        t = y / max(1, height - 1)
        r = int(241 - t * (241 - 219))
        g = int(247 - t * (247 - 234))
        b = int(255 - t * (255 - 254))
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    # Right hairline divider matching web card border
    draw.line([(width - 1, 0), (width - 1, height)], fill=(191, 219, 254))

    emblem = icon_rgba.resize((104, 104), Image.Resampling.LANCZOS)
    banner.paste(emblem, ((width - 104) // 2, 54), emblem)

    title_font = _load_font(18, bold=True)
    sub_font = _load_font(11, bold=False)

    title = "Votech 3D"
    sub1 = "Printer Monitor"
    sub2 = "Bambu Lab LAN Sync"

    t_box = draw.textbbox((0, 0), title, font=title_font)
    s1_box = draw.textbbox((0, 0), sub1, font=sub_font)
    s2_box = draw.textbbox((0, 0), sub2, font=sub_font)

    draw.text(((width - (t_box[2] - t_box[0])) // 2, 174), title, fill=(15, 23, 42), font=title_font)
    draw.text(((width - (s1_box[2] - s1_box[0])) // 2, 200), sub1, fill=(37, 99, 235), font=sub_font)
    draw.text(((width - (s2_box[2] - s2_box[0])) // 2, 220), sub2, fill=(100, 116, 139), font=sub_font)

    # Bottom accent bar
    draw.rounded_rectangle([(32, 260), (width - 32, 264)], radius=2, fill=(37, 99, 235))
    return banner


def _build_small_wizard_icon(icon_rgba: Image.Image) -> Image.Image:
    width, height = 55, 58
    canvas = Image.new("RGB", (width, height), (255, 255, 255))
    emblem = icon_rgba.resize((46, 46), Image.Resampling.LANCZOS)
    canvas.paste(emblem, ((width - 46) // 2, (height - 46) // 2), emblem)
    return canvas


def prepare_assets() -> dict[str, Path]:
    if not SOURCE_LOGO.exists():
        raise FileNotFoundError(f"Missing source Votech 3D logo at {SOURCE_LOGO}")

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    with Image.open(SOURCE_LOGO) as raw:
        square_rgba = _crop_outer_white(raw)

    png_path = ASSETS_DIR / "votech3d-icon.png"
    ico_path = ASSETS_DIR / "votech3d.ico"
    wizard_bmp_path = ASSETS_DIR / "installer-wizard.bmp"
    small_bmp_path = ASSETS_DIR / "installer-small.bmp"

    square_rgba.resize((256, 256), Image.Resampling.LANCZOS).save(png_path, format="PNG")
    square_rgba.save(
        ico_path,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    _build_wizard_banner(square_rgba).save(wizard_bmp_path, format="BMP")
    _build_small_wizard_icon(square_rgba).save(small_bmp_path, format="BMP")

    return {
        "png": png_path,
        "ico": ico_path,
        "wizard_bmp": wizard_bmp_path,
        "small_bmp": small_bmp_path,
    }


if __name__ == "__main__":
    outputs = prepare_assets()
    for key, path in outputs.items():
        print(f"Generated {key}: {path}")

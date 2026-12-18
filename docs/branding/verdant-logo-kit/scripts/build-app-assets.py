#!/usr/bin/env python3
"""Compose Verdant app icon assets into assets/images/ from kit exports.

Renders transparent glyph PNGs (via the logo-design render_png.py), crops
each glyph to its alpha bbox, scales it to the target glyph width, and
pastes it centred. Run from repo root:
    python3 docs/branding/verdant-logo-kit/scripts/build-app-assets.py
Requires Pillow. Icon colourway: Bright Emerald #21AB7D on Obsidian #09090B.
"""

import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path.cwd()
KIT = ROOT / "docs/branding/verdant-logo-kit"
OUT = ROOT / "assets/images"
TMP = KIT / "renders" / "glyphs"
OBSIDIAN = (9, 9, 11, 255)

RENDER = ROOT / ".agents/skills/logo-design/scripts/render_png.py"


def render(svg: Path, out_name: str, size: int = 1024) -> Image.Image:
    TMP.mkdir(parents=True, exist_ok=True)
    out = TMP / out_name
    subprocess.run(
        [sys.executable, str(RENDER), str(svg), "-o", str(out),
         "--size", str(size)],
        check=True, capture_output=True,
    )
    return Image.open(out).convert("RGBA")


def glyph_only(img: Image.Image) -> Image.Image:
    bbox = img.getchannel("A").getbbox()
    return img.crop(bbox) if bbox else img


def paste_centered(canvas: Image.Image, glyph: Image.Image,
                   glyph_width: int, dy: int = 0) -> Image.Image:
    scale = glyph_width / glyph.width
    resized = glyph.resize(
        (glyph_width, round(glyph.height * scale)), Image.LANCZOS
    )
    x = (canvas.width - resized.width) // 2
    y = (canvas.height - resized.height) // 2 + dy
    canvas.alpha_composite(resized, (x, y))
    return canvas


def solid(size: int, color=OBSIDIAN) -> Image.Image:
    return Image.new("RGBA", (size, size), color)


def main() -> None:
    bright = glyph_only(render(
        KIT / "exports/symbol/verdant-symbol-mono-21ab7d.svg",
        "glyph-bright.png"))
    white = glyph_only(render(
        KIT / "exports/symbol/verdant-symbol-white.svg",
        "glyph-white.png"))

    paste_centered(solid(1024), bright, 680, dy=-8).convert("RGB").save(
        OUT / "icon.png")

    paste_centered(Image.new("RGBA", (1080, 1080), (0, 0, 0, 0)),
                   bright, 540).save(OUT / "android-icon-foreground.png")
    solid(1080).save(OUT / "android-icon-background.png")
    paste_centered(Image.new("RGBA", (1080, 1080), (0, 0, 0, 0)),
                   white, 540).save(OUT / "android-icon-monochrome.png")

    paste_centered(Image.new("RGBA", (2048, 2048), (0, 0, 0, 0)),
                   bright, 975).save(OUT / "splash-icon.png")

    tile = Image.open(
        KIT / "exports/symbol/verdant-symbol-app-icon-1024.png"
    ).convert("RGBA")
    tile.resize((48, 48), Image.LANCZOS).save(OUT / "favicon.png")
    print("app assets written to", OUT)


if __name__ == "__main__":
    main()

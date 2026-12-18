#!/usr/bin/env python3
"""Build Verdant logo masters: refined symbol (+ small-size cut) and lockups
with the wordmark outlined from Plus Jakarta Sans 700 Bold (project font
dependency, OFL). Run from repo root:
    python3 docs/branding/verdant-logo-kit/scripts/build-masters.py
Outputs go to ../masters/ next to this script's parent folder.
"""

from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

KIT_DIR = Path(__file__).resolve().parent.parent
MASTERS = KIT_DIR / "masters"
FONT_PATH = (
    Path("node_modules/@expo-google-fonts/plus-jakarta-sans/700Bold/"
         "PlusJakartaSans_700Bold.ttf")
)
WORD = "verdant"
TRACKING_EM = -0.02  # tightened tracking, in em

# Final symbol geometry (refined from concept v3): V silhouette with a flat
# valley base (x110..146 at y192), notch apex (128,132), and a centred
# precision slit (x114..142, y149..159) cut into the valley mass.
SYMBOL_PATH = "M52 64 H100 L128 132 L156 64 H204 L146 192 H110 Z"
SLIT_PATH = "M114 149 H142 V159 H114 Z"
SYMBOL_WITH_SLIT = (
    f'<path id="symbol" fill="#000000" fill-rule="evenodd" '
    f'd="{SYMBOL_PATH} {SLIT_PATH}"/>'
)
SYMBOL_SMALL = f'<path id="symbol" fill="#000000" d="{SYMBOL_PATH}"/>'


def svg_wrap(viewbox_w: int, viewbox_h: int, title: str, body: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'viewBox="0 0 {viewbox_w} {viewbox_h}" width="{viewbox_w}" '
        f'height="{viewbox_h}" role="img" aria-labelledby="title">\n'
        f'  <title id="title">{title}</title>\n{body}\n</svg>\n'
    )


def wordmark_paths() -> tuple[list[str], int, int]:
    """Return (path elements in font units, total advance, unitsPerEm)."""
    font = TTFont(FONT_PATH)
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    glyph_set = font.getGlyphSet()
    hmtx = font["hmtx"]
    tracking = round(TRACKING_EM * upm)
    elements: list[str] = []
    x = 0
    for char in WORD:
        glyph_name = cmap[ord(char)]
        pen = SVGPathPen(glyph_set)
        glyph_set[glyph_name].draw(pen)
        elements.append(
            f'<path transform="translate({x},0)" d="{pen.getCommands()}"/>'
        )
        x += hmtx[glyph_name][0] + tracking
    total = x - tracking  # no trailing tracking after last glyph
    return elements, total, upm


def wordmark_group(x: float, baseline: float, font_size: float,
                   fill: str = "#000000") -> tuple[str, float]:
    elements, total, upm = wordmark_paths()
    scale = font_size / upm
    width_px = total * scale
    inner = "\n    ".join(elements)
    group = (
        f'<g id="wordmark" fill="{fill}" '
        f'transform="translate({x:.1f},{baseline:.1f}) scale({scale:.5f},{-scale:.5f})">\n'
        f"    {inner}\n  </g>"
    )
    return group, width_px


def build() -> None:
    MASTERS.mkdir(parents=True, exist_ok=True)

    (MASTERS / "verdant-symbol-final.svg").write_text(
        svg_wrap(256, 256, "Verdant logo symbol (master, one-colour black)",
                 f"  {SYMBOL_WITH_SLIT}")
    )
    (MASTERS / "verdant-symbol-small.svg").write_text(
        svg_wrap(256, 256,
                 "Verdant logo symbol, small-size cut without slit",
                 f"  {SYMBOL_SMALL}")
    )

    # Horizontal lockup: symbol left (native 256 box), wordmark baseline y=168.
    group, width_px = wordmark_group(238, 168, 104)
    canvas_w = round(238 + width_px + 24)
    body = f"  {SYMBOL_WITH_SLIT}\n  {group}"
    (MASTERS / "verdant-horizontal-final.svg").write_text(
        svg_wrap(canvas_w, 256,
                 "Verdant logo, horizontal lockup (master, one-colour black)",
                 body)
    )

    # Wordmark only.
    group, width_px = wordmark_group(24, 112, 104)
    canvas_w = round(width_px + 48)
    (MASTERS / "verdant-wordmark-final.svg").write_text(
        svg_wrap(canvas_w, 160,
                 "Verdant wordmark (master, one-colour black)", f"  {group}")
    )

    # Stacked lockup: symbol scaled 1.5 and centred, wordmark centred below.
    group, width_px = wordmark_group(0, 420, 88)
    start_x = (512 - width_px) / 2
    group, _ = wordmark_group(start_x, 420, 88)
    body = (
        f'  <g transform="translate(64,10) scale(1.5)">{SYMBOL_WITH_SLIT}</g>\n'
        f"  {group}"
    )
    (MASTERS / "verdant-stacked-final.svg").write_text(
        svg_wrap(512, 512,
                 "Verdant logo, stacked lockup (master, one-colour black)",
                 body)
    )
    print(f"masters written to {MASTERS}")


if __name__ == "__main__":
    build()

# Verdant logo kit — handover

Final logo kit for the name **Verdant**, chosen at the concept checkpoint over
Sterling and Assay (see `../logo-concepts/concepts-round1.png` and
`../logo-concepts/DISCOVERY-BRIEF.md`). Built with the `logo-design` skill,
Phase 7 (kit). Applied to the app and web dashboard: display name Verdant,
scheme `verdant`, Android/iOS ID `dev.blly.verdant`, icons in
`assets/images/`, web titles/metadata/favicon. The Expo `slug` intentionally
stays `spendsense` (tied to the existing EAS projectId) — see Open items.

## Contents

- `masters/` — SVG sources (one-colour black):
  `verdant-symbol-final.svg` (with slit) ·
  `verdant-symbol-small.svg` (no-slit small-size cut) ·
  `verdant-horizontal-final.svg` · `verdant-stacked-final.svg` ·
  `verdant-wordmark-final.svg`. All wordmarks are outlined paths.
- `scripts/build-masters.py` — regenerates the masters from the refined
  geometry + Plus Jakarta Sans 700 Bold glyph outlines. Run from repo root.
- `exports/symbol/` — black/white/mono variants, square, favicon, app icon,
  PNG renders, and the web/PWA icon set (`--web-icons`, small cut).
- `exports/appicon-full/` — primary app icon: full symbol **with slit**,
  Bright Emerald `#21AB7D` on Obsidian `#09090B` tile.
- `exports/alt-emerald-tile/` — alternate app icon: white symbol on Emerald.
- `exports/horizontal/`, `exports/stacked/` — black/white/mono lockups + PNG.
- `presentation/presentation.html` — final client board (5 slides: title/brief,
  concept, mockups, comparison, recommendation). Slide PNGs could not be
  exported in the build environment (no Chromium); open the HTML in a browser.
- `BRAND-GUIDELINES.md` — one-page usage guide (clear space, minimum sizes,
  palette with conversions, approved pairs, don'ts).

## Test results

- `svg_audit.py`: symbol 99/100, horizontal 97/100, stacked 98/100,
  wordmark 97/100 (heuristic production-readiness). No live text, rasters,
  or filters in masters.
- Concepts were rendered and visually inspected at every iteration; the
  concept sheet shows 64/32/16 px sizes (all three marks read at 16 px;
  the slit dissolves gracefully at favicon sizes, hence the no-slit cut).
- Palette contrast computed with WCAG luminance (see guidelines §4).

## Open items (before locking the name in the app)

- [ ] Trademark search: "Verdant" for financial software/services and the
      V-with-slit mark (USPTO + target markets). Not legal clearance.
- [ ] Domain: `verdant.com` and dictionary fallbacks were already registered
      at last check; plan is the owned `blly.my.id` domain
      (e.g. `verdant.blly.my.id`) — register/configure the subdomain.
- [ ] Social/app-store handle availability for `@verdant`-style names.
- [ ] EAS: create a new EAS project under the `verdant` slug if the old
      `spendsense` slug (kept for the existing projectId) becomes a problem;
      credentials exist per package, so regenerate for `dev.blly.verdant`.
- [ ] Pantone proof-matching if print becomes a channel (values marked TBD
      in guidelines; do not guess from screen values).

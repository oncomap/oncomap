#!/usr/bin/env python3
"""Generate the social-card image served at /og-image.png.

Link previewers (LinkedIn, Slack, X) fetch a single static image and often
render it a few hundred pixels wide, so the card carries a wordmark, one line
of positioning and the headline counts -- nothing that dissolves at thumbnail
size. Counts are read from the compiled summary so the card cannot drift from
the catalog; run this after build/compile.py when the totals change.

    uv run python scripts/make_og_image.py
"""

from __future__ import annotations

import json
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SUMMARY = ROOT / "build" / "dist" / "summary.json"
OUT = ROOT / "web" / "public" / "og-image.png"

# LinkedIn's large-card ratio (~1.91:1). Squarer images get cropped or demoted
# to a small thumbnail.
W, H = 1200, 627

# Design tokens mirrored from web/src/styles/global.css.
INK = (22, 32, 42)
WHITE = (255, 255, 255)
PRIMARY = (0, 99, 154)
PRIMARY_LIGHT = (125, 196, 236)
MUTED = (156, 172, 186)

FONT_DIRS = [
    "/System/Library/Fonts/Supplemental/",
    "/System/Library/Fonts/",
    "/usr/share/fonts/truetype/dejavu/",
]
BOLD_NAMES = ["Arial Bold.ttf", "DejaVuSans-Bold.ttf", "Helvetica.ttc"]
REGULAR_NAMES = ["Arial.ttf", "DejaVuSans.ttf", "Helvetica.ttc"]


def _font(names: list[str], size: int) -> ImageFont.FreeTypeFont:
    for directory in FONT_DIRS:
        for name in names:
            path = pathlib.Path(directory) / name
            if path.exists():
                try:
                    return ImageFont.truetype(str(path), size)
                except OSError:
                    continue
    return ImageFont.load_default(size)


def _counts() -> tuple[int, int, int]:
    if not SUMMARY.exists():
        sys.exit(f"missing {SUMMARY.relative_to(ROOT)} -- run build/compile.py first")
    data = json.loads(SUMMARY.read_text())
    return (
        int(data["dataset_count"]),
        int(data["distinct_cancer_types"]),
        len(data["by_platform"]),
    )


def main() -> int:
    datasets, cancer_types, platforms = _counts()

    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)

    # Accent rule down the left edge, echoing the site's primary.
    d.rectangle([0, 0, 14, H], fill=PRIMARY)

    pad = 86
    d.text((pad, 96), "OncoMap", font=_font(BOLD_NAMES, 108), fill=WHITE)
    d.text(
        (pad, 232),
        "The curated catalogue of public",
        font=_font(REGULAR_NAMES, 46),
        fill=PRIMARY_LIGHT,
    )
    d.text(
        (pad, 288),
        "spatial-omics data for oncology",
        font=_font(REGULAR_NAMES, 46),
        fill=PRIMARY_LIGHT,
    )

    # Headline counts: the one thing a scroller reads.
    y = 404
    stat_font = _font(BOLD_NAMES, 62)
    label_font = _font(REGULAR_NAMES, 27)
    x = pad
    for value, label in (
        (f"{datasets}", "datasets"),
        (f"{cancer_types}", "cancer types"),
        (f"{platforms}", "platforms"),
    ):
        d.text((x, y), value, font=stat_font, fill=WHITE)
        d.text((x, y + 76), label, font=label_font, fill=MUTED)
        x += (
            max(
                d.textlength(value, font=stat_font),
                d.textlength(label, font=label_font),
            )
            + 92
        )

    d.text(
        (pad, H - 78),
        "oncomap.org",
        font=_font(REGULAR_NAMES, 32),
        fill=MUTED,
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUT, "PNG", optimize=True)
    kb = OUT.stat().st_size / 1024
    print(f"wrote {OUT.relative_to(ROOT)} ({W}x{H}, {kb:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

# Renders the launcher icons: the UI's snowflake (ic-snowflake) on a dark rounded tile.
# Usage: make-launcher-icon.py out.png [--setup]   (--setup adds a mint download badge for Frosty Setup.app)
import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
setup = '--setup' in sys.argv[2:]
S = 2048  # 2x supersample of 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
# macOS icon grid: 824/1024 tile, ~22.5% corner radius.
tile = int(S * 824 / 1024); off = (S - tile) // 2; r = int(tile * 0.225)
grad = Image.new('RGBA', (tile, tile))
top, bot = (0x1E, 0x2E, 0x38), (0x0B, 0x10, 0x14)
gd = ImageDraw.Draw(grad)
for y in range(tile):
    t = y / tile
    gd.line([(0, y), (tile, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bot)) + (255,))
mask = Image.new('L', (tile, tile), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, tile - 1, tile - 1], r, fill=255)
img.paste(grad, (off, off), mask)
d = ImageDraw.Draw(img)
d.rounded_rectangle([off, off, off + tile - 1, off + tile - 1], r, outline=(0x8F, 0xD3, 0xE8, 70), width=6)
# ic-snowflake, viewBox 24, drawn at ~58% of the tile.
size = tile * 0.58; scale = size / 20; ox = S / 2 - 12 * scale; oy = S / 2 - 12 * scale
P = lambda x, y: (ox + x * scale, oy + y * scale)
lines = [[(2, 12), (22, 12)], [(12, 2), (12, 22)], [(20, 16), (16, 12), (20, 8)], [(4, 8), (8, 12), (4, 16)],
         [(16, 4), (12, 8), (8, 4)], [(8, 20), (12, 16), (16, 20)]]
ice = (0x8F, 0xD3, 0xE8, 255); w = int(1.9 * scale)
for pts in lines:
    pp = [P(*p) for p in pts]
    d.line(pp, fill=ice, width=w, joint='curve')
    for x, y in pp:
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=ice)
if setup:
    # Mint badge, bottom-right, with a download arrow (= install / set up).
    br = tile * 0.15; cx, cy = off + tile - br * 1.45, off + tile - br * 1.45
    d.ellipse([cx - br - 18, cy - br - 18, cx + br + 18, cy + br + 18], fill=(0x0B, 0x10, 0x14, 255))
    d.ellipse([cx - br, cy - br, cx + br, cy + br], fill=(0xB4, 0xF0, 0xC4, 255))
    ink = (0x0B, 0x10, 0x14, 255); aw = int(br * 0.16)
    a = [(cx, cy - br * 0.5), (cx, cy + br * 0.38)]; head = [(cx - br * 0.36, cy + br * 0.02), (cx, cy + br * 0.38), (cx + br * 0.36, cy + br * 0.02)]
    d.line(a, fill=ink, width=aw); d.line(head, fill=ink, width=aw, joint='curve')
    for x, y in a + head: d.ellipse([x - aw / 2, y - aw / 2, x + aw / 2, y + aw / 2], fill=ink)
img.resize((1024, 1024), Image.LANCZOS).save(out)

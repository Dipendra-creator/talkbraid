"""Draws the PNG icons from img/mark.svg (straight-edged shapes only). Needs Pillow."""
import pathlib, re
from PIL import Image, ImageDraw
img = pathlib.Path(__file__).parent.parent / 'extension' / 'img'
K = 32
big = Image.new('RGB', (64 * K, 64 * K), '#1d1440'); d = ImageDraw.Draw(big)
for fill, path in re.findall(r'<path fill="(#\w+)" d="M([^"]+?)Z"', (img / 'mark.svg').read_text()):
    d.polygon([tuple(float(v) * K for v in p.split()) for p in path.split('L')], fill=fill)
mask = Image.new('L', big.size); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 64 * K - 1, 64 * K - 1), 14 * K, fill=255); big.putalpha(mask)
for s in (16, 32, 48, 128): big.resize((s, s), Image.LANCZOS).save(img / f'icon-{s}.png')

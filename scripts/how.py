"""Writes docs/how.svg, the moving picture at the top of the README."""
import pathlib
T = 12  # seconds for one round
PINK, BLUE, GREEN, INK = '#e3156d', '#2a3be0', '#0a7b57', '#1d1440'
rows = [(BLUE, 'Asha', '00:04', 'The website is ready. Do we start on Monday?', 104, 108),
        (GREEN, 'Ravi', '00:09', 'Yes, Monday. I will write the message tonight.', 160, 180),
        (PINK, 'You', '00:14', 'Good. I will check the prices before Friday.', 216, 252)]
css, body = [], []
for i, (c, who, at, text, y, start) in enumerate(rows):
    a = 4 + i * 16  # per cent of the round when this voice starts
    css.append(f'@keyframes r{i}{{0%,{a}%{{stroke-dashoffset:1}}{a + 13}%,96%{{stroke-dashoffset:0;opacity:1}}100%{{stroke-dashoffset:0;opacity:0}}}}'
               f'@keyframes t{i}{{0%,{a + 11}%{{opacity:0;transform:translateX(-10px)}}{a + 15}%,96%{{opacity:1;transform:none}}100%{{opacity:0}}}}'
               f'.r{i}{{animation:r{i} {T}s linear infinite}}.t{i}{{animation:t{i} {T}s ease-out infinite}}')
    up, down = 60, 300
    d = f'M-20 {start} C60 {start} 70 {up if i % 2 else down} 150 {up if i % 2 else down} S230 {down if i % 2 else up} 300 {down if i % 2 else up} S370 {y} 440 {y}'
    body.append(f'<path class="r{i}" pathLength="1" d="{d}" stroke="{c}"/>')
    body.append(f'<g class="t{i}"><rect x="430" y="{y - 22}" width="10" height="44" fill="{c}"/><text x="456" y="{y - 5}"><tspan font-weight="700" fill="{c}">{who}</tspan><tspan dx="8" font-size="14" fill="#5b5380">{at}</tspan></text><text x="456" y="{y + 16}">{text}</text></g>')
css.append(f'@keyframes n{{0%,54%{{opacity:0;transform:translateY(12px)}}60%,96%{{opacity:1;transform:none}}100%{{opacity:0}}}}.n{{animation:n {T}s ease-out infinite}}')
note = f'<g class="n"><rect x="414" y="264" width="522" height="76" fill="{INK}"/><text class="w" x="434" y="293" font-weight="700">Minutes, saved to your Notion</text><text class="w" x="434" y="320">To do: Ravi writes the message tonight <tspan fill="#ffbf1f">00:09</tspan></text></g>'
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 360" role="img" aria-label="Three voices flow in as ribbons, become a transcript with names and times, then minutes in Notion">
<style>path{{fill:none;stroke-width:22;stroke-dasharray:1;stroke-linecap:butt}}text{{font:17px system-ui,-apple-system,"Segoe UI",sans-serif;fill:{INK}}}text.w{{fill:#fff}}{''.join(css)}@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>
<rect width="960" height="360" fill="#ffbf1f"/><rect x="414" y="66" width="522" height="188" fill="#fff"/>
{chr(10).join(b for b in body if b.startswith('<path'))}
{chr(10).join(b for b in body if b.startswith('<g'))}
{note}
</svg>
'''
(pathlib.Path(__file__).parent.parent / 'docs' / 'how.svg').write_text(svg)

"""Draws the logo colour options from the approved v4 shapes. Usage: CHROMIUM=path python3 colours.py"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
CUT = '<path fill="{cut}" d="M48 72A24 24 0 0 1 72 48H208L176 80H80V176L48 208Z"/>'
PAPER, NIGHT = '#fcfcfb', '#141517'
INK, SNOW = '#1a1b1e', '#ecedee'

OPTIONS = [
    ('1. Green with a mint cut', 'The app accent. One icon file works on light and dark.',
     dict(tile='#0f6b5c', cut='#c4f0e4', word=INK), dict(tile='#0f6b5c', cut='#c4f0e4', word=SNOW)),
    ('2. Ink with a green cut', 'Closest to the black and white set. The tile flips on dark.',
     dict(tile=INK, cut='#5cc2ae', word=INK), dict(tile=SNOW, cut='#0f6b5c', word=SNOW)),
    ('3. Plum with a pink cut', 'A new colour, separate from the app accent.',
     dict(tile='#7a2850', cut='#ffd3e2', word=INK), dict(tile='#7a2850', cut='#ffd3e2', word=SNOW)),
]


def shape(name):
    text = (HERE / name).read_text()
    return int(re.search(r'viewBox="0 0 (\d+) 256"', text)[1]), text.split('</title>')[1].replace('</svg>', '').strip()


def luminance(colour):
    parts = [int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = (p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def draw(name, height, look):
    width, body = shape(name)
    icon, rest = body.split('/>', 1)
    icon = icon.replace('<path ', f'<path fill="{look["tile"]}" ') + '/>'
    return (f'<svg viewBox="0 0 {width} 256" width="{height * width / 256:.1f}" height="{height}">'
            f'{CUT.format(**look)}{icon}<g fill="{look["word"]}">{rest}</g></svg>')


def scene(look, back):
    sizes = ''.join(draw('icon-v4.svg', s, look) for s in (64, 32, 16))
    return f'<div class="scene" style="background:{back}">{draw("icon-v4.svg", 128, look)}{draw("both-v4.svg", 88, look)}<div class="sizes">{sizes}</div></div>'


rows = ''
for title, text, light, dark in OPTIONS:
    rows += f'<h2>{title}</h2><p>{text}</p><div class="pair">{scene(light, PAPER)}{scene(dark, NIGHT)}</div>'
    print(title, *(f'{where}: tile/background {contrast(look["tile"], back):.1f}, cut/tile {contrast(look["cut"], look["tile"]):.1f};'
                   for where, look, back in (('light', light, PAPER), ('dark', dark, NIGHT))))

PAGE = f"""<!doctype html><meta charset="utf-8"><style>
body{{margin:0;padding:32px 40px;width:1600px;box-sizing:border-box;background:#fff;color:{INK};font:20px/28px system-ui,sans-serif}}
h2{{margin:0;font-size:26px;line-height:34px;font-weight:600}} p{{margin:2px 0 12px;color:#4d5157}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:28px}}
.scene{{height:200px;border:1px solid #dcdfe2;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:48px}}
.sizes{{display:flex;align-items:end;gap:20px}}
</style>{rows}"""

with tempfile.TemporaryDirectory(dir=Path.home() / '.cache') as folder:
    page = Path(folder) / 'colours.html'
    page.write_text(PAGE)
    subprocess.run([os.environ['CHROMIUM'], '--headless', '--hide-scrollbars', '--window-size=1600,960',
                    f'--user-data-dir={folder}/profile', f'--screenshot={HERE / "colours-v1.png"}', page.as_uri()],
                   check=True, stderr=subprocess.DEVNULL)

"""Writes the approved logo, option 1, everywhere it is used. Usage: CHROMIUM=path python3 apply.py"""
import base64
import os
import re
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
TILE, CUT, INK, PAPER = '#0f6b5c', '#c4f0e4', '#1a1b1e', '#fcfcfb'
CORNER = 'M48 72A24 24 0 0 1 72 48H208L176 80H80V176L48 208Z'


def paths(name):
    return re.findall(r'<path[^>]*?d="([^"]+)"', (HERE / name).read_text())


def coloured(name, word):
    width = re.search(r'viewBox="0 0 (\d+) 256"', (HERE / name).read_text())[1]
    tile = paths(name)[0]
    rest = (HERE / name).read_text().split('</title>')[1].split('/>', 1)[1].replace('</svg>', '').strip()
    rest = rest and f'<g fill="{word}">{rest}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 256"><path fill="{CUT}" d="{CORNER}"/><path fill="{TILE}" fill-rule="evenodd" d="{tile}"/>{rest}</svg>\n'


icon = coloured('icon-v4.svg', INK)
(ROOT / 'public/icon.svg').write_text(icon)
(ROOT / 'src/landing/logo.svg').write_text(coloured('both-v4.svg', 'currentColor'))
subprocess.run(['rsvg-convert', '-w', '1024', '-h', '1024', '-o', ROOT / 'desktop/package/icon.png', ROOT / 'public/icon.svg'], check=True)


def data(path, kind):
    return f'data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}'


font = data(ROOT / 'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2', 'font/woff2')
PAGE = f"""<!doctype html><meta charset="utf-8"><style>
@font-face{{font-family:S;src:url({font});font-weight:400 700}}
body{{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:{PAPER};color:{INK};font-family:S}}
.logo svg{{position:absolute;left:64px;top:56px;height:56px}}
h1{{position:absolute;left:64px;top:176px;margin:0;width:370px;font-size:58px;line-height:62px;font-weight:500;letter-spacing:-.03em}}
p{{position:absolute;left:64px;top:496px;margin:0;font-size:21px;color:#5b5f66}}
.shot{{position:absolute;left:470px;top:72px;width:760px;height:620px;overflow:hidden;border:1px solid #dcdfe2;border-radius:12px}}
img{{position:absolute;right:30px;top:0;width:1080px}}
</style><div class="logo">{coloured('both-v4.svg', INK)}</div><h1>A browser that asks before it acts.</h1><p>For Linux. The AI runs on your computer.</p>
<div class="shot"><img src="{data(ROOT / 'public/screens/ask.png', 'image/png')}"></div>"""
with tempfile.TemporaryDirectory(dir=Path.home() / '.cache') as folder:
    page = Path(folder) / 'preview.html'
    page.write_text(PAGE)
    subprocess.run([os.environ['CHROMIUM'], '--headless', '--hide-scrollbars', '--window-size=1200,630',
                    f'--user-data-dir={folder}/profile', f'--screenshot={ROOT / "public/preview.png"}', page.as_uri()],
                   check=True, stderr=subprocess.DEVNULL)

"""Draws the README pictures from double-resolution screenshots. Usage: CHROMIUM=path SHOTS=folder python3 images.py"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
LOGO = HERE.parents[1] / 'design/logo'
SHOTS = Path(os.environ['SHOTS']).resolve()
LOOKS = {
    'light': dict(back='linear-gradient(160deg,#eef6f2,#cfe7dd)', edge='rgba(16,40,33,.14)', shade='rgba(15,60,48,.28)', word='#1a1b1e', button='#0f6b5c', text='#ffffff'),
    'dark': dict(back='linear-gradient(160deg,#17302a,#0c1714)', edge='rgba(255,255,255,.14)', shade='rgba(0,0,0,.6)', word='#ecedee', button='#c4f0e4', text='#0c2a24'),
}


def draw(name, width, height, body, style):
    with tempfile.TemporaryDirectory(dir=Path.home() / '.cache') as folder:
        page = Path(folder) / 'page.html'
        page.write_text(f'<!doctype html><meta charset="utf-8"><style>*{{box-sizing:border-box}}body{{margin:0;width:{width}px;height:{height}px}}{style}</style>{body}')
        out = Path(folder) / 'out.png'
        subprocess.run([os.environ['CHROMIUM'], '--headless', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=2', '--default-background-color=00000000',
                        f'--window-size={width},{height}', f'--user-data-dir={folder}/profile', f'--screenshot={out}', page.as_uri()], check=True, stderr=subprocess.DEVNULL)
        subprocess.run(['magick', out, '-strip', '-quality', '88', '-define', 'webp:method=6', HERE / f'images/{name}.webp'], check=True)


for mode, look in LOOKS.items():
    stage = f'.stage{{position:relative;width:100%;height:100%;overflow:hidden;border-radius:22px;background:{look["back"]}}}'
    window = f'.window{{position:absolute;overflow:hidden;border-radius:12px;box-shadow:0 0 0 1px {look["edge"]},0 24px 56px -12px {look["shade"]},0 6px 16px -6px {look["shade"]}}}.window img{{position:absolute;display:block}}'
    for name, shot in (('hero', 'ask'), ('browser', 'browser')):
        draw(f'{name}-{mode}', 1000, 660, f'<div class="stage"><div class="window"><img src="file://{SHOTS}/readme-{shot}-{mode}.png"></div></div>',
             f'{stage}{window}.window{{left:44px;top:44px;width:912px;height:570px}}.window img{{width:913px;left:0;top:0}}')
    draw(f'card-{mode}', 1000, 500, f'<div class="stage"><div class="window page"><img src="file://{SHOTS}/readme-card-{mode}.png"></div><div class="window card"><img src="file://{SHOTS}/readme-card-{mode}.png"></div></div>',
         f'{stage}{window}.page{{left:44px;top:52px;width:560px;height:396px}}.page img{{width:1440px;left:-233px;top:-45px}}.card{{left:528px;top:116px;width:425px;height:300px;border-radius:12px}}.card img{{width:1728px;left:-1277.5px;top:-684px}}')
    text = (LOGO / 'both-v4.svg').read_text()
    icon, rest = text.split('</title>')[1].replace('</svg>', '').strip().split('/>', 1)
    (HERE / f'images/logo-{mode}.svg').write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 811 256"><path fill="#c4f0e4" d="M48 72A24 24 0 0 1 72 48H208L176 80H80V176L48 208Z"/>{icon.replace("<path ", chr(60) + "path fill=" + chr(34) + "#0f6b5c" + chr(34) + " ")}/><g fill="{look["word"]}">{rest}</g></svg>\n')
    draw(f'download-{mode}', 236, 52, '<div class="button">Download for Linux</div>',
         f'.button{{width:236px;height:52px;border-radius:14px;background:{look["button"]};color:{look["text"]};display:grid;place-items:center;font:600 18px/1 "Instrument Sans";letter-spacing:-.01em}}'
         f'@font-face{{font-family:"Instrument Sans";font-weight:400 700;src:url(file://{HERE.parents[1]}/node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2)}}')

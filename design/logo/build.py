"""Draws the logo prototypes and their guide sheet. Needs: pip install fonttools brotli skia-pathops"""
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
FONT = HERE / '../../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2'
font = instantiateVariableFont(TTFont(FONT), {'wght': 700})
removeOverlaps(font, [font.getBestCmap()[ord(c)] for c in 'Inset'])
glyphs, names = font.getGlyphSet(), font.getBestCmap()


def num(v):
    return f'{v:.1f}'.rstrip('0').rstrip('.')


def word(text, x, baseline, scale, tight=-12):
    out = []
    for letter in text:
        glyph = glyphs[names[ord(letter)]]
        pen = SVGPathPen(glyphs, ntos=num)
        glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        out.append(f'<path d="{pen.getCommands()}"/>')
        x += (glyph.width + tight) * scale
    return ''.join(out), x


TILE = 'M72 16H184A56 56 0 0 1 240 72V184A56 56 0 0 1 184 240H72A56 56 0 0 1 16 184V72A56 56 0 0 1 72 16Z'
SOFT = 'M48 72A24 24 0 0 1 72 48H208L176 80H80V176L48 208Z'


def cut(shape):
    return f'<path fill-rule="evenodd" d="{TILE}{shape}"/>'


MARKS = {
    'b2': ('B2', 'Cut in', 'The last version, for comparison.',
           '<path fill-rule="evenodd" d="M64 16H192A48 48 0 0 1 240 64V192A48 48 0 0 1 192 240H64A48 48 0 0 1 16 192V64A48 48 0 0 1 64 16Z'
           'M56 56V200L96 160V96H160L200 56Z"/>'),
    'd1': ('D1', 'Sharp', 'A wider recess with longer, thinner arms, so it reads less like a letter.',
           cut('M48 48H208L176 80H80V176L48 208Z')),
    'd2': ('D2', 'Soft', 'The same, with the inner corner rounded to follow the tile.', cut(SOFT)),
    'd3': ('D3', 'With page', 'The page is back, sitting inside the recess.', cut(SOFT + 'M96 96H208V184A24 24 0 0 1 184 208H96Z')),
}


def svg(body, w=256, title='Inset'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 256" role="img"><title>{title}</title>{body}</svg>\n'


def save(name, body, w=256):
    (HERE / name).write_text(svg(body, w))


VERSION = 'v3'
for key, (_, _, _, mark) in MARKS.items():
    if key != 'b2':
        text, x = word('Inset', 290, 205, 0.27)
        save(f'{key}-symbol-{VERSION}.svg', mark)
        save(f'{key}-lockup-{VERSION}.svg', mark + text, round(x + 12))


def grid(w, step=8):
    lines = ''.join(f'<path d="M{x} 0V256"/>' for x in range(0, w + 1, step)) + ''.join(f'<path d="M0 {y}H{w}"/>' for y in range(0, 257, step))
    return f'<g stroke="#c9d3dc" stroke-width=".3" fill="none">{lines}</g>'


def rules(xs=(), ys=(), w=256):
    return ''.join(f'<path d="M{x} -6V262"/>' for x in xs) + ''.join(f'<path d="M-6 {y}H{w + 6}"/>' for y in ys)


def note(x, y, text, anchor='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}">{text}</text>'


def span(x1, x2, y, text):
    return f'<path class="dim" d="M{x1} {y}H{x2}M{x1} {y - 2.5}V{y + 2.5}M{x2} {y - 2.5}V{y + 2.5}"/>' + note((x1 + x2) / 2, y - 3.5, text)


def rise(y1, y2, x, text):
    return f'<path class="dim" d="M{x} {y1}V{y2}M{x - 2.5} {y1}H{x + 2.5}M{x - 2.5} {y2}H{x + 2.5}"/>' + note(x + 4, (y1 + y2) / 2 + 2.5, text, 'start')


def ring(x, y, r):
    return f'<circle cx="{x}" cy="{y}" r="{r}"/>'


def guide(body, over, notes, w=256):
    return (f'<svg viewBox="-24 -26 {w + 72} 308">{grid(w)}<g fill="#17181a" fill-opacity=".16" stroke="#17181a" stroke-width="1">{body}</g>'
            f'<g class="line">{over}</g><g class="note">{notes}</g></svg>')


DASH = 'stroke-dasharray="6 2 1 2"/>'


def both(*stops):
    pairs = list(zip(stops, stops[1:]))
    return ''.join(span(a, b, -11, b - a) + rise(a, b, 266, b - a) for a, b in pairs)


CORNERS = ''.join(ring(x, y, 56) for x in (72, 184) for y in (72, 184))
AXES = f'<path d="M248 8L8 248M-4 -4L260 260" {DASH}'
GUIDES = {
    'b2': (rules((16, 56, 96, 200, 240), (16, 56, 96, 200, 240)) + AXES + ''.join(ring(x, y, 48) for x in (64, 192) for y in (64, 192)),
           both(16, 56, 96, 200, 240) + note(192, 196, 'r 48') + note(192, 84, '45°')),
    'd1': (rules((16, 48, 80, 208, 240), (16, 48, 80, 208, 240)) + AXES + CORNERS,
           both(16, 48, 80, 208, 240) + note(184, 188, 'r 56') + note(204, 72, '45°')),
    'd2': (rules((16, 48, 80, 208, 240), (16, 48, 80, 208, 240)) + AXES + CORNERS + ring(72, 72, 24),
           both(16, 48, 80, 208, 240) + note(184, 188, 'r 56') + note(72, 75, 'r 56, 24') + note(204, 72, '45°')),
    'd3': (rules((16, 48, 80, 96, 208, 240), (16, 48, 80, 96, 208, 240)) + AXES + CORNERS + ring(72, 72, 24) + ring(184, 184, 24),
           both(16, 48, 80, 96, 208, 240) + note(184, 188, 'r 56, 24') + note(72, 75, 'r 56, 24') + note(204, 72, '45°')),
}


def small(body):
    return ''.join(f'<svg viewBox="0 0 256 256" height="{h}" width="{h}">{body}</svg>' for h in (96, 48, 32, 16))


def card(letter, name, idea, drawing, sizes):
    return f'<section><h2>{letter} <span>{name}</span></h2><p>{idea}</p>{drawing}<div class="sizes">{sizes}</div></section>'


(HERE / f'guides-{VERSION}.html').write_text(f'''<!doctype html><meta charset="utf-8"><title>Inset logo guide lines</title><style>
body{{margin:0;padding:40px;width:1600px;box-sizing:border-box;background:#fff;color:#17181a;font:20px/28px system-ui,sans-serif;display:grid;grid-template-columns:1fr 1fr;gap:32px 48px}}
section{{min-width:0}} h2{{margin:0;font-size:28px;line-height:36px}} h2 span{{font-weight:500}} p{{margin:4px 0 12px;color:#4d5157}}
section>svg{{display:block;width:100%;height:auto}} .sizes{{display:flex;align-items:end;gap:28px;margin-top:12px}}
.line{{fill:none;stroke:#e0245e;stroke-width:.6}} .dim{{fill:none;stroke:#1668c7;stroke-width:.7}} .note text{{font:500 8px system-ui,sans-serif;fill:#1668c7}}
</style>
{''.join(card(letter, name, idea, guide(mark, *GUIDES[key]), small(mark)) for key, (letter, name, idea, mark) in MARKS.items())}
''')

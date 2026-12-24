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


ICON = ('<path fill-rule="evenodd" d="M72 16H184A56 56 0 0 1 240 72V184A56 56 0 0 1 184 240H72A56 56 0 0 1 16 184V72A56 56 0 0 1 72 16Z'
        'M48 72A24 24 0 0 1 72 48H208L176 80H80V176L48 208Z"/>')


def seated(x, baseline, height):
    """The word inset, height measured from the baseline to the top of the dot. Returns shapes, right edge and key measures."""
    u = height / 210
    k, stem, dot, socket = 0.3 * u, 45 * u, 23 * u, 34 * u
    centre, middle = x + stem / 2, baseline - height + dot
    shoulder = middle + (socket ** 2 - (stem / 2) ** 2) ** 0.5
    letters, end = word('nset', x + 60 * u, baseline, k)
    body = (f'<path d="M{num(x)} {num(baseline)}V{num(shoulder)}A{num(socket)} {num(socket)} 0 0 0 {num(x + stem)} {num(shoulder)}V{num(baseline)}Z"/>'
            f'<circle cx="{num(centre)}" cy="{num(middle)}" r="{num(dot)}"/>{letters}')
    return body, end, dict(stem=stem, dot=dot, socket=socket, centre=centre, middle=middle, x_height=baseline - 510 * k)


def svg(body, w=256, title='Inset'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 256" role="img"><title>{title}</title>{body}</svg>\n'


def save(name, body, w=256):
    (HERE / name).write_text(svg(body, w))


VERSION = 'v4'
WORD, end, m = seated(24, 224, 208)
WORD_W = round(end + 18)
beside, end, n = seated(280, 208, 160)
BOTH, BOTH_W = ICON + beside, round(end + 12)
save(f'icon-{VERSION}.svg', ICON)
save(f'word-{VERSION}.svg', WORD, WORD_W)
save(f'both-{VERSION}.svg', BOTH, BOTH_W)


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


def stops(*at):
    return ''.join(span(a, b, -11, b - a) + rise(a, b, 266, b - a) for a, b in zip(at, at[1:]))


def across(ys, w):
    return ''.join(f'<path d="M-6 {num(y)}H{w + 6}"/>' for y in ys)


AXES = f'<path d="M248 8L8 248M-4 -4L260 260" {DASH}'
G_ICON = guide(ICON, rules((16, 48, 80, 208, 240), (16, 48, 80, 208, 240)) + AXES + ''.join(ring(x, y, 56) for x in (72, 184) for y in (72, 184)) + ring(72, 72, 24),
               stops(16, 48, 80, 208, 240) + note(184, 188, 'r 56') + note(72, 75, 'r 56, 24') + note(204, 72, '45°'))
G_WORD = guide(WORD, across((16, 224, m['x_height']), WORD_W) + ''.join(f'<path d="M{num(x)} -6V262"/>' for x in (24, 24 + m['stem'])) + ring(m['centre'], m['middle'], m['dot']) + ring(m['centre'], m['middle'], m['socket']),
               note(WORD_W + 9, 227, 'baseline', 'start') + note(WORD_W + 9, m['x_height'] + 3, 'x-height', 'start') + note(WORD_W + 9, 19, 'dot top', 'start')
               + note(m['centre'] + m['socket'] + 6, m['middle'] - 4, f"dot r {m['dot']:.0f}, cut r {m['socket']:.0f}", 'start'), WORD_W)
G_BOTH = guide(BOTH, across((16, 48, 208, 240), BOTH_W) + ''.join(f'<path d="M{x} -6V262"/>' for x in (16, 48, 208, 240, 280)) + ring(n['centre'], n['middle'], n['dot']) + ring(n['centre'], n['middle'], n['socket']),
               span(16, 240, -11, 224) + span(240, 280, -11, 40) + rise(48, 208, BOTH_W + 10, '160'), BOTH_W)


def at(body, w, height, colour='#000'):
    return f'<svg viewBox="0 0 {w} 256" height="{height}" width="{height * w / 256:.1f}" fill="{colour}">{body}</svg>'


def sizes(body, w, heights):
    return '<div class="sizes">' + ''.join(at(body, w, h) for h in heights) + '</div>'


PAGE = """<!doctype html><meta charset="utf-8"><title>Inset logo</title><style>
body{margin:0;padding:40px;width:1600px;box-sizing:border-box;background:#fff;color:#17181a;font:20px/28px system-ui,sans-serif;display:grid;grid-template-columns:%s;gap:40px 48px}
section{min-width:0} h2{margin:0;font-size:26px;line-height:34px;font-weight:600} p{margin:4px 0 14px;color:#4d5157}
.guide>svg{display:block;width:100%%;height:auto} .sizes{display:flex;align-items:end;gap:32px;margin-top:12px}
.line{fill:none;stroke:#e0245e;stroke-width:.6} .dim{fill:none;stroke:#1668c7;stroke-width:.7} .note text{font:500 8px system-ui,sans-serif;fill:#1668c7}
.scene{height:250px;border:1px solid #dcdfe2;border-radius:14px;background:#fcfcfb;display:flex;align-items:center;justify-content:center;gap:40px;overflow:hidden} .dark{background:#141517}
.tab{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #dcdfe2;border-radius:10px;padding:10px 60px 10px 14px;font-size:15px}
</style>"""


def block(title, text, inside, cls='guide'):
    return f'<section class="{cls}"><h2>{title}</h2><p>{text}</p>{inside}</section>'


(HERE / f'guides-{VERSION}.html').write_text(PAGE % '520px 1fr' + block('Icon', 'Soft, unchanged from the last round.', G_ICON + sizes(ICON, 256, (96, 48, 32, 16)))
    + block('Word', 'Seated dot. The cut under the dot is a little wider than before.', G_WORD + sizes(WORD, WORD_W, (96, 48, 32, 16)))
    + block('Icon and word', 'The word is exactly as tall as the cut in the icon.', G_BOTH + sizes(BOTH, BOTH_W, (96, 48, 32, 16))).replace('<section class="guide">', '<section class="guide" style="grid-column:1/-1;padding:0 160px">'))


def scene(inside, dark=False):
    return f'<div class="scene{" dark" if dark else ""}">{inside}</div>'


TAB = '<div class="tab">' + at(ICON, 256, 16) + 'Inset</div>'
(HERE / f'in-use-{VERSION}.html').write_text(PAGE % '1fr 1fr 1fr'
    + block('Icon only', 'Browser tab, app icon, small spaces.', scene(TAB + at(ICON, 256, 110)), '') + block('Icon and word', 'Website header, README, link preview.', scene(at(BOTH, BOTH_W, 96)), '')
    + block('Word only', 'Large and alone, such as the welcome page.', scene(at(WORD, WORD_W, 130)), '')
    + ''.join(f'<section>{scene(x, True)}</section>' for x in (at(ICON, 256, 110, '#ecedee'), at(BOTH, BOTH_W, 96, '#ecedee'), at(WORD, WORD_W, 130, '#ecedee'))))

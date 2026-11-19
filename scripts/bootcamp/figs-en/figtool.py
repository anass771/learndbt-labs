#!/usr/bin/env python3
"""
English versions of the SQL Bootcamp figures: the original PNG is kept, only its French text lines are replaced.

  python3 figtool.py detect <name>      -> work/<name>.boxes.png (numbered line boxes) + work/<name>.boxes.json (OCR hints)
  python3 figtool.py render <name>      -> reads work/<name>.en.json, writes out/<name>.png + work/<name>.compare.png

<name>.en.json:
  {"skip": true}                                   the figure has no French to change (no English file is made)
  {"lines": {"3": "Server: a powerful machine", "7": "receives the queries"},
   "merge": [[3, 4]],                              optional: boxes treated as one line (replaced by one text)
   "size": {"3": 0.9},                             optional: font size factor for a line
   "add":  [{"x": 500, "y": 80, "text": "...", "size": 15, "color": "#1d2330"}]}  optional extra text (rare)
Every box that is not listed keeps its original pixels (SQL code, product names, numbers, English words…).
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
FIGS = '/home/user/learndbtlabs/apps/web/public/bootcamp/figs'
WORK, OUT = os.path.join(HERE, 'work'), os.path.join(HERE, 'out')
FONT = os.path.join(HERE, 'font', 'Virgil.ttf')
FALLBACK = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
SANS = FALLBACK
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)


def load(name):
    return np.array(Image.open(os.path.join(FIGS, name + '.png')).convert('RGB')).astype(int)


def ink_mask(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    sat = a.max(-1) - a.min(-1)
    return (lum < 150) | ((sat > 120) & (lum < 175))


def detect(name):
    a = load(name); m = ink_mask(a)
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    objs = ndimage.find_objects(lab)
    glyphs = []
    for i, sl in enumerate(objs):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        area = (lab[sl] == i + 1).sum()
        if h <= 26 and w <= 60 and area >= 3 and not (w > 30 and h < 4) and not (h > 18 and w > 18 and area > 0.6 * h * w):
            glyphs.append([sl[1].start, sl[0].start, sl[1].stop, sl[0].stop])
    glyphs.sort(key=lambda g: (g[1], g[0]))
    # group glyphs into lines: vertical overlap and a small horizontal gap
    lines = []
    for g in sorted(glyphs, key=lambda g: g[0]):
        best = None
        for L in lines:
            ov = min(L[3], g[3]) - max(L[1], g[1])
            hmin = min(L[3] - L[1], g[3] - g[1])
            cy_ok = abs((L[1] + L[3]) / 2 - (g[1] + g[3]) / 2) < max(7, 0.45 * (L[3] - L[1]))
            gap = g[0] - L[2]
            band_ok = L[4] < 3 or (g[1] >= L[1] - 4 and g[3] <= L[3] + 5)
            if band_ok and (ov >= 0.35 * hmin or cy_ok) and -2 <= gap <= max(11, 0.75 * min(16, L[3] - L[1])):
                best = L; break
        if best: best[0], best[1], best[2], best[3] = min(best[0], g[0]), min(best[1], g[1]), max(best[2], g[2]), max(best[3], g[3]); best[4] += 1
        else: lines.append(g + [1])
    lines = [L for L in lines if L[4] >= 2 or (L[2] - L[0]) >= 6]
    lines.sort(key=lambda L: (round(L[1] / 6), L[0]))
    boxes = []
    import subprocess
    for i, (x0, y0, x1, y1, k) in enumerate(lines):
        crop = Image.fromarray(a[max(0, y0 - 3):y1 + 3, max(0, x0 - 3):x1 + 3].astype('uint8')).resize(((x1 - x0 + 6) * 3, (y1 - y0 + 6) * 3), Image.LANCZOS)
        p = os.path.join(WORK, f'_ocr-{name}.png'); crop.save(p)
        txt = subprocess.run(['tesseract', p, '-', '-l', 'fra+eng', '--psm', '7'], capture_output=True, text=True).stdout.strip()
        boxes.append({'id': i, 'box': [x0, y0, x1, y1], 'ocr': txt})
    json.dump(boxes, open(os.path.join(WORK, name + '.boxes.json'), 'w'), ensure_ascii=False, indent=1)
    # annotated picture, 2x so the numbers stay readable
    im = Image.fromarray(a.astype('uint8')).resize((a.shape[1] * 2, a.shape[0] * 2), Image.LANCZOS)
    d = ImageDraw.Draw(im); f = ImageFont.truetype(FALLBACK, 18)
    for b in boxes:
        x0, y0, x1, y1 = [v * 2 for v in b['box']]
        d.rectangle([x0 - 2, y0 - 2, x1 + 2, y1 + 2], outline=(230, 0, 180), width=2)
        d.text((x0 - 2, y0 - 22), str(b['id']), fill=(230, 0, 180), font=f)
    im.save(os.path.join(WORK, name + '.boxes.png'))
    for b in boxes: print(b['id'], b['box'], b['ocr'])


def text_width(s, size):
    return sum(char_font(c, size).getlength(c) for c in s)


_fonts = {}
def char_font(c, size):
    from fontTools.ttLib import TTFont
    if 'cmap' not in _fonts: _fonts['cmap'] = TTFont(FONT).getBestCmap()
    path = FONT if ord(c) in _fonts['cmap'] else FALLBACK
    key = (path, size)
    if key not in _fonts: _fonts[key] = ImageFont.truetype(path, size)
    return _fonts[key]


def draw_text(d, cx, cy, s, size, color, img=None):
    """Text drawn at 4x with a light stroke, then scaled down: the weight of the PDF-rasterised originals."""
    S = 4; w = text_width(s, size * S); asc, desc = char_font('A', size * S).getmetrics()
    layer = Image.new('L', (int(w) + 8 * S, asc + desc + 8 * S), 0); ld = ImageDraw.Draw(layer); x = 4 * S
    sw = 0
    for c in s:
        f = char_font(c, size * S); ld.text((x, 4 * S), c, fill=255, font=f, stroke_width=sw, stroke_fill=255); x += f.getlength(c)
    small = layer.resize((max(1, layer.width // S), max(1, layer.height // S)), Image.LANCZOS)
    col = color if isinstance(color, tuple) else tuple(int(color.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
    solid = Image.new('RGB', small.size, col)
    x0 = round(cx - small.width / 2); y0 = round(cy - 4)  # cy: the text origin (top of the ascender line)
    d._image.paste(solid, (x0, y0), small)



def text_mask(s, size, sans=False):
    """Anti-aliased mask of a text line (4x supersampled), origin at (4, 4). sans: the web page font (captures)."""
    S = 4; fnt = (lambda c, z: ImageFont.truetype(SANS, z)) if sans else char_font
    w = sum(fnt(c, size * S).getlength(c) for c in s); asc, desc = fnt('A', size * S).getmetrics()
    layer = Image.new('L', (int(w) + 8 * S, asc + desc + 8 * S), 0); ld = ImageDraw.Draw(layer); x = 4 * S
    for c in s:
        f = fnt(c, size * S); ld.text((x, 4 * S), c, fill=255, font=f); x += f.getlength(c)
    small = layer.resize((max(1, layer.width // S), max(1, layer.height // S)), Image.LANCZOS)
    bb = small.getbbox() or (0, 0, small.width, small.height)
    return small.crop(bb)


def ring_bg(a, x0, y0, x1, y1):
    H, W = a.shape[:2]
    ring = np.concatenate([a[max(0, y0 - 2), x0:x1], a[min(H - 1, y1 + 1), x0:x1], a[y0:y1, max(0, x0 - 2)], a[y0:y1, min(W - 1, x1 + 1)]])
    vals, counts = np.unique(ring, axis=0, return_counts=True); return tuple(int(v) for v in vals[counts.argmax()])


def to_rgb(c):
    return c if isinstance(c, tuple) else tuple(int(c.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))


def apply_patches(a, img, spec):
    """'erase': boxes painted with the colour around them. 'patch': a box erased, then new text drawn in it
    (light-on-dark titles, rotated labels, lines the detector missed)."""
    for x0, y0, x1, y1 in spec.get('erase', []):
        bg = ring_bg(a, x0, y0, x1, y1); ImageDraw.Draw(img).rectangle([x0, y0, x1 - 1, y1 - 1], fill=bg)
    for p in spec.get('patch', []):
        x0, y0, x1, y1 = p['box']; rot = int(p.get('rotate', 0))
        bg = to_rgb(p['bg']) if 'bg' in p else ring_bg(a, x0, y0, x1, y1)
        if 'color' in p: color = to_rgb(p['color'])
        else:
            reg = a[y0:y1, x0:x1].reshape(-1, 3); dist = np.abs(reg - np.array(bg)).sum(1)
            far = reg[dist >= np.percentile(dist, 90)] if len(reg) else np.array([[29, 35, 48]])
            color = tuple(int(v) for v in np.median(far, 0))
        ImageDraw.Draw(img).rectangle([x0, y0, x1 - 1, y1 - 1], fill=bg)
        if not p.get('text', '').strip(): continue
        along, across = ((x1 - x0), (y1 - y0)) if rot % 180 == 0 else ((y1 - y0), (x1 - x0))
        size = p.get('size') or max(9, round(across * 0.95))
        sans = p.get('font') == 'sans'
        while size > 8 and text_mask(p['text'], size, sans).width > along - 4: size -= 1
        m = text_mask(p['text'], size, sans)
        if rot: m = m.rotate(rot, expand=True, resample=Image.BICUBIC)
        if p.get('align') == 'left' and rot == 0: px = x0 + 2
        else: px = round((x0 + x1) / 2 - m.width / 2)
        py = round((y0 + y1) / 2 - m.height / 2) + int(p.get('dy', 0))
        img.paste(Image.new('RGB', m.size, color), (px + int(p.get('dx', 0)), py), m)


def light(name):
    """Light text on a dark fill (e.g. white titles on dark blue): candidate line boxes, ids L0, L1…"""
    a = load(name); lum = a @ np.array([0.299, 0.587, 0.114])
    darkfill = ndimage.binary_closing(lum < 150, structure=np.ones((5, 5)), iterations=3)
    m = (lum > 200) & ndimage.binary_erosion(darkfill | (lum > 200), iterations=1) & ndimage.binary_dilation(lum < 150, iterations=3)
    lab, n = ndimage.label(m, structure=np.ones((3, 3))); glyphs = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if 3 <= h <= 26 and w <= 40 and (lab[sl] == i + 1).sum() >= 4:
            glyphs.append([sl[1].start, sl[0].start, sl[1].stop, sl[0].stop])
    lines = []
    for g in sorted(glyphs, key=lambda g: g[0]):
        for L in lines:
            if abs((L[1] + L[3]) / 2 - (g[1] + g[3]) / 2) < 7 and -2 <= g[0] - L[2] <= 12:
                L[0], L[1], L[2], L[3] = min(L[0], g[0]), min(L[1], g[1]), max(L[2], g[2]), max(L[3], g[3]); L[4] += 1; break
        else: lines.append(g + [1])
    lines = [L for L in lines if L[4] >= 3]
    im = Image.fromarray(a.astype('uint8')).resize((a.shape[1] * 2, a.shape[0] * 2)); d = ImageDraw.Draw(im); f = ImageFont.truetype(FALLBACK, 18)
    for i, (x0, y0, x1, y1, k) in enumerate(lines):
        print(f'L{i}', [x0 - 2, y0 - 2, x1 + 2, y1 + 2], k, 'glyphs')
        d.rectangle([x0 * 2 - 4, y0 * 2 - 4, x1 * 2 + 4, y1 * 2 + 4], outline=(255, 0, 200), width=2); d.text((x0 * 2, y0 * 2 - 24), f'L{i}', fill=(255, 0, 200), font=f)
    im.save(os.path.join(WORK, name + '.light.png'))


def render(name):
    spec = json.load(open(os.path.join(WORK, name + '.en.json'), encoding='utf-8'))
    out = os.path.join(OUT, name + '.png')
    if spec.get('skip'):
        if os.path.exists(out): os.remove(out)
        print(name, 'skip'); return
    a = load(name); bj = json.load(open(os.path.join(WORK, name + '.boxes.json')))
    boxes = {b['id']: b['box'] for b in bj}; ocr = {b['id']: b['ocr'] for b in bj}
    for grp in spec.get('merge', []):
        bs = [boxes.pop(i) for i in grp[1:]] + [boxes[grp[0]]]
        boxes[grp[0]] = [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]
    m = ink_mask(a); img = Image.fromarray(a.astype('uint8')); d = ImageDraw.Draw(img); H, W = m.shape
    jobs = []
    for k, text in spec.get('lines', {}).items():
        x0, y0, x1, y1 = boxes[int(k)]
        reg = a[y0:y1, x0:x1].reshape(-1, 3); mk = m[y0:y1, x0:x1].reshape(-1)
        inks = reg[mk]
        if len(inks):
            lum = inks @ np.array([0.299, 0.587, 0.114]); dark = inks[lum <= np.percentile(lum, 30)]
            color = tuple(int(v) for v in np.median(dark, 0))
        else: color = (29, 35, 48)
        ring = np.concatenate([a[max(0, y0 - 3), x0:x1], a[min(H - 1, y1 + 2), x0:x1], a[y0:y1, max(0, x0 - 3)], a[y0:y1, min(W - 1, x1 + 2)]])
        vals, counts = np.unique(ring, axis=0, return_counts=True); bg = tuple(int(v) for v in vals[counts.argmax()])
        # room: from the line centre, walk left/right until a non-background pixel that is not part of the line
        cy = (y0 + y1) // 2; row = a[cy]; bgarr = np.array(bg)
        def free(x, step):
            while 0 < x < W - 1:
                if np.abs(row[x] - bgarr).sum() > 40 and not (x0 - 2 <= x <= x1 + 2): return x
                x += step
            return x
        left, right = free(x0 - 3, -1), free(x1 + 3, 1)
        fr = spec.get('fr', {}).get(k) or ocr.get(int(k), '')
        jobs.append((x0, y0, x1, y1, text, color, bg, left, right, float(spec.get('size', {}).get(k, 1.0)), fr))
    for j in jobs:
        d.rectangle([j[0] - 2, j[1] - 2, j[2] + 1, j[3] + 1], fill=j[6])
    for x0, y0, x1, y1, text, color, bg, left, right, sf, fr in jobs:
        ref = fr.strip() if len(fr.strip()) >= 3 else 'Hello'
        b100 = ImageFont.truetype(FONT, 100).getbbox(ref)
        size = round(100 * (y1 - y0) / max(1, b100[3] - b100[1]))  # same ink height as the French line
        if len(fr.strip()) >= 6:  # better: the same width as the French line (OCR text, same font)
            size = round(100 * (x1 - x0) / max(1, text_width(ref, 100)))
        size = max(9, min(40, round(size * sf)))
        if text.strip() == '': continue
        avail = 2 * min((x0 + x1) / 2 - left, right - (x0 + x1) / 2) - 8
        while size > 9 and text_width(text, size) > avail: size -= 1
        bt = ImageFont.truetype(FONT, size).getbbox(ref); bb = bt[3]
        origin = y1 - bb  # same baseline region: the French ink bottom sits where it did
        draw_text(d, (x0 + x1) / 2, origin, text, size, color)
    for t in spec.get('add', []):
        draw_text(d, t['x'], t['y'] - t.get('size', 15) * 0.6, t['text'], t.get('size', 15), t.get('color', '#1d2330'))
    apply_patches(a, img, spec)
    img.save(out)
    cmp_ = Image.new('RGB', (W, H * 2 + 10), 'white'); cmp_.paste(Image.fromarray(a.astype('uint8')), (0, 0)); cmp_.paste(img, (0, H + 10))
    cmp_.save(os.path.join(WORK, name + '.compare.png'))
    print(name, 'ok', len(jobs), 'lines')


if __name__ == '__main__':
    {'detect': detect, 'render': render, 'light': light}[sys.argv[1]](sys.argv[2])

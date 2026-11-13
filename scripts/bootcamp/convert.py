"""
Turns the structure extracted from the SQL Bootcamp PDFs (extract.py) into course modules:
one module per chapter (content/modules/sbNN-*.yaml), one lesson per section, figures cropped from the pages
(apps/web/public/bootcamp/figs/).

    python3 scripts/bootcamp/convert.py            # extracts the four PDFs, then writes modules and figures
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata

import yaml
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'reference', 'sql-bootcamp')
FIGS = os.path.join(ROOT, 'apps', 'web', 'public', 'bootcamp', 'figs')
MODULES = os.path.join(ROOT, 'content', 'modules')
TRACK = 'sql-bootcamp'
# key, file, phase, level, id prefix
BOOKS = [
    ('deb', 'SQL_Bootcamp_Niveau_Debutant_Complet.pdf', 10, 'beginner'),
    ('int', 'SQL_Bootcamp_Niveau_Intermediaire_Complet.pdf', 11, 'intermediate'),
    ('adv', 'SQL_Bootcamp_Niveau_Avance_Complet.pdf', 12, 'advanced'),
    ('lab', 'SQL_Bootcamp_Labs_Projets.pdf', 13, 'advanced'),
]
CALLOUTS = {'attention': 'WARNING', 'astuce': 'TIP', 'à retenir': 'IDEA', 'objectif': 'OBJECTIVES', 'avant de commencer': 'NOTE', 'remarque': 'NOTE',
            'bonne pratique': 'TIP', 'exercice': 'LAB', 'à toi de jouer': 'LAB', 'piège': 'TRAP', 'pour aller plus loin': 'DEEP', 'exemple': 'EXAMPLE',
            'livrable': 'SUMMARY', 'vérification': 'SUMMARY', 'en résumé': 'IDEA', 'résumé': 'IDEA', 'rappel': 'NOTE', 'conseil': 'TIP', 'important': 'WARNING'}


# ── Reading the tree ────────────────────────────────────────────────
def leaves(n):
    """Every text run under a node, in reading order: (run, page, first run of its piece?, inside a Code element?)."""
    def go(n, code):
        if 'runs' in n:
            for i, r in enumerate(n['runs']):
                yield r, n['p'], i == 0, code
        else:
            for k in n['k']:
                yield from go(k, code or n.get('s') == 'Code')
    return go(n, False)


def plain(n, nl=' '):
    out, prev = '', None
    for r, p, first, _ in leaves(n):
        out += sep(prev, r, p, first, out, nl) + r['t']
        prev = (r, p)
    return out


def sep(prev, r, page, first, before, nl):
    """What goes between two runs: a line break in the PDF is a space in a paragraph, a new line in a code block."""
    if prev is None:
        return ''
    pr, pp = prev
    broke = r['nl'] or (first and (pp != page or abs(r['y0'] - pr['y0']) > 6))
    if not broke:
        return ''
    if nl == '\n':
        return '\n'
    if before.endswith((' ', ' ')) or r['t'].startswith(' '):
        return ''
    if re.search(r'\w-$', before) and not before.endswith(' -'):
        return ''   # the line was broken after a hyphen (c'est-à-|dire)
    return ' '


def is_mono(n):
    st = [r['st'] for r, *_ in leaves(n) if r['t'].strip()]
    return bool(st) and all(s.startswith('m') for s in st)


def esc(t):
    return t.replace('\\', '\\\\').replace('*', '\\*').replace('<', '&lt;').replace('>', '&gt;').replace('`', '\\`').replace('|', '\\|')


def inline(nodes, styles=True):
    """Inline content → Markdown (bold, italic, inline code)."""
    segs, out_len, prev = [], '', None
    for n in nodes:
        for r, p, first, code in leaves(n):
            s = sep(prev, r, p, first, out_len, ' ')
            kind = 'c' if (code or 'm' in r['st']) else ('b' if 'b' in r['st'] else '') + ('i' if 'i' in r['st'] else '')
            if not styles and kind != 'c':
                kind = ''
            if s:
                if segs and kind == 'c' and segs[-1][0] == 'c':
                    segs[-1][1] += s
                else:
                    segs.append(['', s])
            if segs and segs[-1][0] == kind:
                segs[-1][1] += r['t']
            else:
                segs.append([kind, r['t']])
            out_len += s + r['t']
            prev = (r, p)
    # merge neighbours of the same kind (a separator may have been inserted between them)
    merged = []
    for k, t in segs:
        if merged and (merged[-1][0] == k or (not t.strip() and k != 'c')):
            merged[-1][1] += t
        else:
            merged.append([k, t])
    out = ''
    for k, t in merged:
        if not t.strip() or k == '':
            out += esc(t) if k != 'c' else t
            continue
        lead, core, trail = t[:len(t) - len(t.lstrip())], t.strip(), t[len(t.rstrip()):]
        if k == 'c':
            tick = '``' if '`' in core else '`'
            pad = ' ' if '`' in core else ''
            out += f'{lead}{tick}{pad}{core}{pad}{tick}{trail}'
        else:
            m = {'b': '**', 'i': '*', 'bi': '***'}[k]
            out += f'{lead}{m}{esc(core)}{m}{trail}'
    return re.sub(r'[  ]{2,}', ' ', out).strip()


# ── Blocks ──────────────────────────────────────────────────────────
SQL_WORD = re.compile(r'\b(select|from|where|insert\s+into|update|delete|create|alter|drop|with|use|exec|declare|truncate|merge|begin|if)\b', re.I)


def code_block(n):
    text = '\n'.join(line.rstrip() for line in plain(n, '\n').replace(' ', ' ').split('\n')).strip('\n')
    lang = 'sql' if SQL_WORD.search(text) or text.lstrip().startswith(('--', '/*')) else 'text'
    fence = '````' if '```' in text else '```'
    return f'{fence}{lang}\n{text}\n{fence}'


def table(n):
    rows = []
    for tr in walk_type(n, 'TR'):
        cells = [(c.get('s'), inline([c], styles=c.get('s') != 'TH').replace('\n', ' ') or ' ') for c in tr['k'] if c.get('s') in ('TH', 'TD')]
        if cells:
            rows.append(cells)
    if not rows:
        return ''
    width = max(len(r) for r in rows)
    head = rows[0] if all(t == 'TH' for t, _ in rows[0]) else None
    body = rows[1:] if head else rows
    line = lambda cells: '| ' + ' | '.join([c for _, c in cells] + [' '] * (width - len(cells))) + ' |'
    out = [line(head) if head else '| ' + ' | '.join([' '] * width) + ' |', '|' + ' --- |' * width]
    return '\n'.join(out + [line(r) for r in body])


def walk_type(n, t):
    if 'runs' in n:
        return
    for k in n['k']:
        if k.get('s') == t:
            yield k
        elif 'k' in k and k.get('s') != 'Table':
            yield from walk_type(k, t)
        elif k.get('s') == 'Table' and t != 'TR':
            yield from walk_type(k, t)


BLOCK = {'P', 'L', 'Table', 'Figure', 'H1', 'H2', 'H3', 'H4', 'H5', 'BlockQuote', 'Div', 'Part', 'Sect'}


def is_block(n, top):
    if 'runs' in n:
        return False
    s = n.get('s')
    if s in BLOCK:
        return True
    if s == 'NonStruct':   # a <pre> (monospace only) or a <div> (it contains blocks, or stands alone between blocks)
        if is_mono(n) and (top or '\n' in plain(n, '\n')):
            return True
        return top or any(is_block(k, False) for k in n['k'])
    return False


class Book:
    def __init__(self, key, data, pdf):
        self.key, self.data, self.pdf = key, data, pdf
        self.fig_n, self.pages_png = 0, {}
        self.bottom = (0, None)   # (page, lowest y) of the last block written, to know where a figure starts

    # Where a block sits on the pages: {page: (lowest y, highest y)}
    def extent(self, n):
        ext = {}
        for r, p, *_ in leaves(n):
            lo, hi = ext.get(p, (1e9, -1e9))
            ext[p] = (min(lo, r['y0']), max(hi, r['y1']))
        return ext

    def page_png(self, page):
        if page not in self.pages_png:
            d = tempfile.mkdtemp()
            subprocess.run(['pdftoppm', '-r', '144', '-f', str(page + 1), '-l', str(page + 1), '-png', self.pdf, os.path.join(d, 'p')], check=True)
            self.pages_png = {page: Image.open(os.path.join(d, os.listdir(d)[0])).convert('RGB')}   # keep one page in memory
        return self.pages_png[page]

    def figure(self, n):
        cap = next(iter(walk_type(n, 'Caption')), None)
        caption = inline([cap], styles=False) if cap else ''
        body = {'k': [k for k in n['k'] if k is not cap], 's': 'x'}
        ext, cext = self.extent(body), self.extent(cap) if cap else {}
        page = min(ext) if ext else (min(cext) if cext else None)
        if page is None:
            return ''
        H = self.data['pages'][page][3]
        scale = 2.0
        img = self.page_png(page)
        bp, by = self.bottom
        top_pt = by if (bp == page and by is not None) else H - 12
        bot_pt = cext[page][1] + 1 if page in cext else (ext[page][0] - 14 if page in ext else 20)
        if page in ext:   # never cut inside the figure's own text
            top_pt = max(top_pt, ext[page][1] + 2) if top_pt < ext[page][1] else top_pt
            bot_pt = min(bot_pt, ext[page][0] - 2)
        top, bot = int((H - top_pt) * scale), int((H - bot_pt) * scale)
        px = img.load()
        white = lambda y: all(min(px[x, y]) > 244 for x in range(40, img.width - 40, 3))
        limit = int((H - ext[page][1]) * scale) if page in ext else bot
        while top < limit and not white(top):   # leave the box of the block above (code, callout)
            top += 1
        if bot <= top + 8:
            return f'*{caption}*' if caption else ''
        crop = img.crop((0, top, img.width, bot))
        box = Image.eval(crop.convert('L'), lambda v: 255 if v < 245 else 0).getbbox()
        if not box:
            return f'*{caption}*' if caption else ''
        crop = crop.crop((max(0, box[0] - 8), max(0, box[1] - 6), min(crop.width, box[2] + 8), min(crop.height, box[3] + 6)))
        self.fig_n += 1
        name = f'{self.key}-{self.fig_n:03d}.png'
        os.makedirs(FIGS, exist_ok=True)
        crop.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(FIGS, name), optimize=True)
        alt = re.sub(r'[\[\]\n*`\\]', '', caption) or 'Schéma'
        return f'![{alt}](/bootcamp/figs/{name})' + (f'\n\n*{caption}*' if caption else '')

    def blocks(self, kids, top=True, depth=0):
        """A sequence of nodes → Markdown blocks. Inline nodes between two blocks form a paragraph."""
        out, run = [], []

        def flush():
            if run:
                t = inline(run)
                if t:
                    out.append(t)
                run.clear()

        for n in kids:
            if not is_block(n, top):
                run.append(n)
                continue
            flush()
            md = self.block(n, depth)
            if md:
                out.append(md)
            ext = self.extent(n)
            if ext:
                p = max(ext)
                self.bottom = (p, ext[p][0])
        flush()
        return out

    def block(self, n, depth=0):
        s = n.get('s')
        if s in ('H3', 'H4', 'H5'):
            return ('## ' if s == 'H3' else '### ') + inline([n], styles=False)
        if s == 'P':
            return '\n\n'.join(self.blocks(n['k'], top=False, depth=depth))
        if s == 'Table':
            return table(n)
        if s == 'Figure':
            return self.figure(n)
        if s == 'L':
            return self.list(n, depth)
        if s == 'NonStruct' and is_mono(n):
            return code_block(n)
        if s in ('NonStruct', 'Div', 'BlockQuote', 'Sect', 'Part'):
            return self.callout(n, depth)
        return '\n\n'.join(self.blocks(n['k'], top=False, depth=depth))

    def list(self, n, depth):
        items = []
        for li in n['k']:
            if li.get('s') != 'LI':
                continue
            lbl = next((k for k in li['k'] if k.get('s') == 'Lbl'), None)
            label = plain(lbl).strip() if lbl else ''
            kids = [k for k in li['k'] if k is not lbl]
            if len(kids) == 1 and kids[0].get('s') == 'LBody':
                kids = kids[0]['k']
            parts = self.blocks(kids, top=False, depth=depth + 1)
            mark = f'{label} ' if re.fullmatch(r'\d+[.)]', label) else '- '
            mark = mark.replace(')', '.')
            pad = ' ' * len(mark)
            body = '\n\n'.join(parts) if parts else ''
            items.append(mark + body.replace('\n', '\n' + pad))
        return '\n'.join(items) if all('\n' not in i for i in items) else '\n\n'.join(items)

    def callout(self, n, depth):
        parts = self.blocks(n['k'], top=False, depth=depth)
        if not parts:
            return ''
        m = re.match(r'\*\*([^*]{2,40}?)\s*[.:]?\*\*\s*[.:]?\s*', parts[0])
        kind, title = 'NOTE', None
        if m:
            label = m.group(1).strip()
            key = next((k for k in CALLOUTS if label.lower().startswith(k)), None)
            if key or len(label) < 28:
                kind, title = CALLOUTS.get(key, 'NOTE'), label
                parts[0] = parts[0][m.end():]
        body = '\n\n'.join(p for p in parts if p.strip())
        head = f'> [!{kind}|{title}]' if title else f'> [!{kind}]'
        return head + '\n>\n' + '\n'.join(('> ' + l).rstrip() for l in body.split('\n'))


# ── Chapters → modules ──────────────────────────────────────────────
def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:40].strip('-')


def words(md):
    return len(re.findall(r'\w+', md))


class Str(str):
    pass


yaml.add_representer(Str, lambda d, v: d.represent_scalar('tag:yaml.org,2002:str', v, style='|'), Dumper=yaml.SafeDumper)


def convert(book_key, pdf, phase, level, first_order):
    with tempfile.NamedTemporaryFile(suffix='.json') as tmp:
        subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'extract.py'), pdf, tmp.name], check=True, stderr=subprocess.DEVNULL)
        data = json.load(open(tmp.name))
    doc = data['tree']
    while doc.get('s') != 'Document' and len(doc.get('k', [])) == 1:
        doc = doc['k'][0]
    book = Book(book_key, data, pdf)
    chapters, cur, lesson = [], None, None
    pending = []

    def close():
        nonlocal pending
        if cur is not None and pending and lesson is not None:
            lesson['nodes'] = pending
        pending = []

    for n in doc['k']:
        s = n.get('s')
        if s == 'H1':
            title = plain(n).strip()
            close()
            if not re.match(r'(\d+\.|Projet)\s', title):
                cur, lesson = None, None
                continue
            cur = {'title': title, 'lessons': []}
            chapters.append(cur)
            lesson = {'title': 'Introduction', 'nodes': []}
            cur['lessons'].append(lesson)
        elif cur is None:
            continue
        elif s == 'H2':
            close()
            lesson = {'title': plain(n).strip(), 'nodes': []}
            cur['lessons'].append(lesson)
        else:
            pending.append(n)
    close()

    modules = []
    for ci, ch in enumerate(chapters):
        m = re.match(r'(\d+)\.\s+(.*)', ch['title'])
        num, title = (int(m.group(1)), m.group(2)) if m else (None, ch['title'])
        mid = f'sb{num:02d}-{slug(title)}' if num else f'sbp{ci + 1}-{slug(re.sub(r"^Projet \d+ – ", "", title))}'
        prefix = mid.split('-')[0]
        lessons = []
        for li, l in enumerate(ch['lessons']):
            book.bottom = (0, None)
            body = '\n\n'.join(book.blocks(l['nodes']))
            if not body.strip():
                continue
            lab = re.match(r'Lab\s+([\d.]+)', l['title'])
            lessons.append({
                'id': f'{prefix}-l{lab.group(1).replace(".", "-")}' if lab else f'{prefix}-s{li:02d}',
                'title': 'Vue d’ensemble' if l['title'] == 'Introduction' else l['title'],
                'kind': 'demo' if lab else 'course',
                'minutes': max(5, round(words(body) / 140 / 5) * 5),
                'body': Str(body + '\n'),
            })
        first = re.sub(r'[*`\\]', '', next((p for p in lessons[0]['body'].split('\n\n') if p and p[0] not in '#>|!`-'), title))
        summary = re.split(r'(?<=[.!?])\s', first)[0][:220]
        modules.append({
            'id': mid, 'track': TRACK, 'phase': phase, 'order': first_order + ci, 'title': title, 'summary': summary, 'level': level,
            'minutes': sum(l['minutes'] for l in lessons), 'skills': ['sql'], 'objectives': [],
            'pdf_chapters': [f'SQL Bootcamp — {ch["title"]}'],
            'intro': {'objectives': [l['title'] for l in lessons if l['title'] != 'Vue d’ensemble'][:8], 'prerequisites': []},
            'lessons': lessons, 'quiz': None, 'labs': [],
        })
    print(f'{book_key}: {len(modules)} modules, {sum(len(m["lessons"]) for m in modules)} lessons, {book.fig_n} figures')
    return modules


def main():
    for f in os.listdir(MODULES):
        if f.startswith('sb'):
            os.remove(os.path.join(MODULES, f))
    if os.path.isdir(FIGS):
        for f in os.listdir(FIGS):
            os.remove(os.path.join(FIGS, f))
    order, prev = 101, None
    for key, file, phase, level in BOOKS:
        for m in convert(key, os.path.join(SRC, file), phase, level, order):
            if prev:
                m['intro']['prerequisites'] = []
            with open(os.path.join(MODULES, m['id'] + '.yaml'), 'w') as fh:
                fh.write('# Generated by scripts/bootcamp/convert.py from reference/sql-bootcamp — re-run the script instead of editing.\n')
                yaml.safe_dump(m, fh, allow_unicode=True, sort_keys=False, width=1000)
            order, prev = m['order'] + 1, m['id']


if __name__ == '__main__':
    main()

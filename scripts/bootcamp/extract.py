"""
Reads a tagged PDF of the SQL Bootcamp (reference/sql-bootcamp/*.pdf, printed from HTML by Chrome) and writes its
structure as JSON: headings, paragraphs, lists, tables, code and figures, with the text of every piece.

The structure comes from the PDF's own tag tree (H1, H2, P, L, Table, Code, Figure…); the text comes from the page
content, grouped by marked-content id, so that line breaks, fonts (bold, italic, monospace) and positions are kept.

    python3 scripts/bootcamp/extract.py <file.pdf> <out.json>
"""
import json
import sys
from pdfminer.converter import PDFLayoutAnalyzer
from pdfminer.pdfdocument import PDFDocument
from pdfminer.pdfinterp import PDFPageInterpreter, PDFResourceManager
from pdfminer.pdfpage import PDFPage
from pdfminer.pdfparser import PDFParser
from pdfminer.pdftypes import PDFObjRef, resolve1


class Chars(PDFLayoutAnalyzer):
    """Collects every character of a page under its marked-content id."""

    def __init__(self, rm):
        super().__init__(rm, laparams=None)
        self.stack, self.by_mcid = [], {}

    def begin_tag(self, tag, props=None):
        p = resolve1(props) if props is not None else {}
        self.stack.append(p.get('MCID') if isinstance(p, dict) else None)

    def end_tag(self):
        if self.stack:
            self.stack.pop()

    def render_char(self, matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate):
        adv = super().render_char(matrix, font, fontsize, scaling, rise, cid, ncs, graphicstate)
        it = self.cur_item._objs[-1]
        mcid = next((m for m in reversed(self.stack) if m is not None), None)
        if mcid is not None:
            self.by_mcid.setdefault(mcid, []).append((it.get_text(), it.x0, it.y0, it.x1, it.y1, font.fontname.split('+')[-1], it.size))
        return adv

    def receive_layout(self, ltpage):
        pass


def style(font):
    f = font.lower()
    return ('m' if any(k in f for k in ('consol', 'courier', 'mono', 'menlo', 'cascadia')) else '') + ('b' if 'bold' in f or 'semibold' in f else '') \
        + ('i' if 'italic' in f or 'oblique' in f else '') + ('h' if 'inkfree' in f else '')


def runs_of(chars):
    """Characters → runs of one style on one line: {t, st, x0, x1, y0, y1, nl} (nl: this run starts a new line)."""
    out, prev_y = [], None
    for ch, x0, y0, x1, y1, font, size in chars:
        st = style(font)
        new_line = prev_y is not None and abs(y0 - prev_y) > max(2.0, size * 0.4)
        if out and not new_line and out[-1]['st'] == st:
            r = out[-1]
            r['t'] += ch; r['x1'] = max(r['x1'], x1); r['y0'] = min(r['y0'], y0); r['y1'] = max(r['y1'], y1)
            r['cx'].append(round(x0, 1))
        else:
            out.append({'t': ch, 'st': st, 'x0': round(x0, 1), 'x1': round(x1, 1), 'y0': round(y0, 1), 'y1': round(y1, 1), 'sz': round(size, 1), 'nl': bool(new_line), 'cx': [round(x0, 1)]})
        prev_y = y0
    for r in out:
        r['x1'], r['y0'], r['y1'] = round(r['x1'], 1), round(r['y0'], 1), round(r['y1'], 1)
        if 'm' not in r['st']:
            del r['cx']   # character positions are only needed to rebuild the columns of code blocks
    return out


def main(src, dst):
    fp = open(src, 'rb')
    doc = PDFDocument(PDFParser(fp))
    rm = PDFResourceManager()
    dev = Chars(rm)
    interp = PDFPageInterpreter(rm, dev)
    pages, text, sizes = {}, {}, []
    for i, page in enumerate(PDFPage.create_pages(doc)):
        pages[page.pageid] = i
        dev.by_mcid, dev.stack = {}, []
        interp.process_page(page)
        sizes.append([round(float(v), 1) for v in page.mediabox])
        for mcid, chars in dev.by_mcid.items():
            text[(i, mcid)] = runs_of(chars)

    def walk(node, page):
        node = resolve1(node)
        if isinstance(node, int):
            return {'p': page, 'runs': text.get((page, node), [])}
        if not isinstance(node, dict):
            return None
        pg = node.get('Pg')
        if isinstance(pg, PDFObjRef):
            page = pages.get(pg.objid, page)
        if resolve1(node.get('Type')) is not None and getattr(resolve1(node.get('Type')), 'name', '') == 'MCR':
            return {'p': page, 'runs': text.get((page, resolve1(node.get('MCID'))), [])}
        kids = resolve1(node.get('K'))
        kids = kids if isinstance(kids, list) else [] if kids is None else [kids]
        out = {'s': getattr(resolve1(node.get('S')), 'name', '?'), 'k': [k for k in (walk(c, page) for c in kids) if k]}
        a = resolve1(node.get('A'))
        for d in (a if isinstance(a, list) else [a] if a else []):
            d = resolve1(d)
            if isinstance(d, dict):
                for key in ('ColSpan', 'RowSpan', 'ListNumbering'):
                    if key in d:
                        v = resolve1(d[key])
                        out[key.lower()] = getattr(v, 'name', v)
        return out

    root = resolve1(doc.catalog['StructTreeRoot'])
    tree = walk(root.get('K'), 0) if not isinstance(resolve1(root.get('K')), list) else {'s': 'Root', 'k': [walk(k, 0) for k in resolve1(root.get('K'))]}
    json.dump({'pages': sizes, 'tree': tree}, open(dst, 'w'), ensure_ascii=False)
    print(f'{src}: {len(sizes)} pages, {len(text)} text pieces')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])

#!/usr/bin/env python3
"""
Translation of the course content (lessons, quizzes, labs, exam bank, traps…) between English and French.

The dbt book is written in English and translated into French (content/i18n/fr/); the SQL Bootcamp is written in French and
translated into English (content/i18n/en/). Technical terms are never translated. Code blocks, inline code, links, file names
and ids are copied unchanged: only prose is translated, and every translated text is checked against its source.

    python3 scripts/i18n/content.py docs                     list the documents and their size
    python3 scripts/i18n/content.py show  <doc>              the texts to translate (prose blocks are numbered: path#n)
    python3 scripts/i18n/content.py apply <doc> <file>       check and store translations from a text file:
                                                               @@ path            then the translated text
                                                               @@ path#3 ...      for the blocks of a markdown text
    python3 scripts/i18n/content.py status [doc]             how much is translated, what is stale

A translated unit is stored in content/i18n/<lang>/<doc>.yaml as `path: {h: <hash of the source text>, t: <text>}`; when the
source changes, the hash no longer matches and the translation is ignored (shown as stale by `status`).
"""
import glob
import hashlib
import json
import os
import re
import sys

import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
C = os.path.join(ROOT, 'content')


# ── The documents ───────────────────────────────────────────────────
def load(p):
    return yaml.safe_load(open(os.path.join(C, p), encoding='utf-8'))


def docs():
    """doc id → (source language, loader of the source data)."""
    d = {}
    for f in sorted(glob.glob(os.path.join(C, 'modules', '*.yaml'))):
        i = os.path.basename(f)[:-5]
        d[i.split('-')[0] if i.startswith('sb') else i] = ('fr' if i.startswith('sb') else 'en', (lambda f=f: yaml.safe_load(open(f, encoding='utf-8'))), f)
    d['_plans'] = ('en', lambda: {'plans': load('plans.yaml')}, None)
    d['_skills'] = ('en', lambda: {'skills': load('skills.yaml')}, None)
    d['_cert'] = ('en', lambda: load('certification.yaml'), None)
    d['_mock'] = ('en', lambda: load('mock-exams.yaml'), None)
    d['_traps'] = ('en', lambda: load('practice/traps.yaml'), None)
    d['_cheats'] = ('en', lambda: load('practice/cheatsheets.yaml'), None)
    d['_sql'] = ('en', lambda: load('practice/sql.yaml'), None)
    d['_sqlbc'] = ('fr', lambda: load('practice/sql-bootcamp.yaml'), None) if os.path.exists(os.path.join(C, 'practice/sql-bootcamp.yaml')) else None
    d['_sqlbl'] = ('fr', lambda: load('practice/sql-bootcamp-labs.yaml'), None) if os.path.exists(os.path.join(C, 'practice/sql-bootcamp-labs.yaml')) else None
    return {k: v for k, v in d.items() if v}


def out_lang(doc, docs_):
    return 'en' if docs_[doc][0] == 'fr' else 'fr'


# ── Paths: a/b/c, where a segment is a key, a list index, or the id of an element of a list ──
def get(obj, path):
    for seg in path.split('/'):
        if isinstance(obj, list):
            if seg.isdigit() and not any(isinstance(x, dict) and 'id' in x for x in obj):
                obj = obj[int(seg)]
            else:
                obj = next((x for x in obj if isinstance(x, dict) and str(x.get('id')) == seg), None)
        elif isinstance(obj, dict):
            obj = obj.get(seg)
        else:
            return None
        if obj is None:
            return None
    return obj


def units(doc, data):
    """[(path, kind)] of the texts of a document that are translated. kind: md (blocks) or text."""
    u = []
    add = lambda p, k='text': u.append((p, k))

    def has(o, k):
        return isinstance(o, dict) and isinstance(o.get(k), str) and o[k].strip()

    if doc.startswith('_'):
        for p in data.get('plans', []):
            for k in ('name', 'tagline', 'description'):
                if has(p, k): add(f"plans/{p['id']}/{k}")
        for s in data.get('skills', []):
            for k in ('name', 'description'):
                if has(s, k): add(f"skills/{s['id']}/{k}")
        if doc == '_cert':
            for d in data['domains']:
                add(f"domains/{d['id']}/name")
                for o in d['objectives']: add(f"domains/{d['id']}/objectives/{o['id']}/text")
        if doc == '_mock':
            for e in data['exams']:
                for k in ('title', 'description'):
                    if has(e, k): add(f"exams/{e['id']}/{k}")
            for q in data['bank']: question_units(q, f"bank/{q['id']}", add)
        if doc == '_traps':
            for t in data['topics']: add(f"topics/{t['id']}/label")
            for t in data['traps']:
                add(f"traps/{t['id']}/title", 'md'); add(f"traps/{t['id']}/body", 'md')
                if has(t, 'where'): add(f"traps/{t['id']}/where")
        if doc == '_cheats':
            for s in data['sheets']: add(f"sheets/{s['id']}/title"); add(f"sheets/{s['id']}/body", 'md')
        if doc in ('_sql', '_sqlbc', '_sqlbl'):
            for g in data['groups']:
                for k in ('title', 'concept'):
                    if has(g, k): add(f"groups/{g['id']}/{k}")
            for e in data['exercises']:
                for k in ('title', 'prompt', 'hint', 'explain'):
                    if has(e, k): add(f"exercises/{e['id']}/{k}", 'md' if k in ('prompt', 'explain') else 'text')
                for i, h in enumerate(e.get('hints') or []): add(f"exercises/{e['id']}/hints/{i}")
                for k in ('require', 'forbid'):
                    if isinstance(e.get(k), dict) and has(e[k], 'message'): add(f"exercises/{e['id']}/{k}/message")
        return u
    for k in ('title', 'summary'):
        if has(data, k): add(k)
    for i, v in enumerate(data.get('pdf_chapters') or []): add(f'pdf_chapters/{i}')
    for i, v in enumerate((data.get('intro') or {}).get('objectives') or []): add(f'intro/objectives/{i}')
    for l in data['lessons']:
        add(f"lessons/{l['id']}/title"); add(f"lessons/{l['id']}/body", 'md')
    qz = data.get('quiz')
    if qz:
        if has(qz, 'title'): add('quiz/title')
        for q in qz['questions']: question_units(q, f"quiz/questions/{q['id']}", add)
    for lab in data.get('labs') or []:
        b = f"labs/{lab['id']}"
        for k in ('title', 'objective'):
            if has(lab, k): add(f'{b}/{k}')
        if has(lab, 'context'): add(f'{b}/context', 'md')
        for s in lab.get('steps') or []:
            sb = f"{b}/steps/{s['id']}"
            if has(s, 'title'): add(f'{sb}/title')
            if has(s, 'instructions'): add(f'{sb}/instructions', 'md')
            if has(s, 'explanation'): add(f'{sb}/explanation', 'md')
            for i, h in enumerate(s.get('hints') or []):
                if isinstance(h, str): add(f'{sb}/hints/{i}', 'md')
            for i, c in enumerate(s.get('checks') or []):
                if has(c, 'label'): add(f'{sb}/checks/{i}/label')
    return u


def question_units(q, b, add):
    add(f'{b}/prompt', 'md')
    if q['type'] != 'hotspot':   # the options of a hotspot are lines of code
        for i, o in enumerate(q.get('options') or []):
            if isinstance(o, str): add(f'{b}/options/{i}', 'md')
    for i, o in enumerate((q.get('extra') or {}).get('right') or []): add(f'{b}/extra/right/{i}', 'md')
    if q.get('explanation'): add(f'{b}/explanation', 'md')


# ── Markdown blocks ─────────────────────────────────────────────────
FENCE = re.compile(r'^\s{0,3}(`{3,}|~{3,})')


def split_blocks(md):
    """Blocks separated by blank lines (blank lines inside a fenced code block do not split)."""
    out, cur, fence = [], [], None
    for ln in md.split('\n'):
        m = FENCE.match(ln)
        if m:
            if fence is None: fence = m.group(1)[0] * 3
            elif ln.strip().startswith(fence): fence = None
        if not ln.strip() and fence is None:
            if cur: out.append('\n'.join(cur)); cur = []
        else:
            cur.append(ln)
    if cur: out.append('\n'.join(cur))
    return out


def block_kind(b):
    s = b.strip()
    if FENCE.match(s.split('\n')[0]) and s.split('\n')[-1].strip().startswith(('```', '~~~')) and len(s.split('\n')) > 1: return 'code'
    if re.fullmatch(r'!\[[^\]]*\]\([^)]*\)', s): return 'image'
    return 'prose'


def join_blocks(bs):
    return '\n\n'.join(bs)


# ── Checks ──────────────────────────────────────────────────────────
# a code span opens with n backticks and closes with exactly n backticks (CommonMark); a backslash escapes a backtick
INLINE = re.compile(r'(?<![`\\])(`+)(?!`)(?:[^\n]|\n(?![ \t>]*\n))+?(?<!`)\1(?!`)')
FENCED = re.compile(r'(^|\n)\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\s*\2', re.M)
LINK = re.compile(r'\]\(([^)\s]+)\)')
JINJA = re.compile(r'\{\{.*?\}\}|\{%.*?%\}', re.S)
BLANK = re.compile(r'_{3,}|\\_\\_\\_+')
LIST = re.compile(r'^\s*(?:[-*+]|\d+[.)])\s', re.M)


def problems(src, dst, kind):
    p = []
    if sorted([m.group(0) for m in INLINE.finditer(re.sub(FENCED, '', src))]) != sorted([m.group(0) for m in INLINE.finditer(re.sub(FENCED, '', dst))]): p.append('inline code spans differ')
    if [m.group(0).strip() for m in FENCED.finditer(src)] != [m.group(0).strip() for m in FENCED.finditer(dst)]: p.append('fenced code differs')
    if sorted(LINK.findall(src)) != sorted(LINK.findall(dst)): p.append('links differ')
    if sorted(JINJA.findall(re.sub(FENCED, '', re.sub(INLINE, '', src)))) != sorted(JINJA.findall(re.sub(FENCED, '', re.sub(INLINE, '', dst)))): p.append('Jinja differs')
    if len(BLANK.findall(src)) != len(BLANK.findall(dst)): p.append('blanks (____) differ')
    if len(LIST.findall(src)) != len(LIST.findall(dst)): p.append('list items differ')
    if src.count('\n') != dst.count('\n') and (src.lstrip().startswith(('-', '|', '>')) or re.match(r'\s*\d+[.)] ', src)): p.append('number of lines differs')
    sh, dh = re.match(r'\s*(#{1,6})\s', src), re.match(r'\s*(#{1,6})\s', dst)
    if (sh and sh.group(1)) != (dh and dh.group(1)): p.append('heading level differs')
    sc, dc = re.match(r'>\s*\[!([A-Z]+)', src), re.match(r'>\s*\[!([A-Z]+)', dst)
    if (sc and sc.group(1)) != (dc and dc.group(1)): p.append('callout type differs')
    if src.lstrip().startswith('>') != dst.lstrip().startswith('>'): p.append('quote marker differs')
    if re.search(r'\(FR\s*:', dst) or re.search(r'\(EN\s*:', dst) and not re.search(r'\(EN\s*:', src): p.append('left a (FR: …) annotation')
    return p


H = lambda s: hashlib.sha1(s.encode('utf-8')).hexdigest()[:10]


def store_path(doc, lang):
    return os.path.join(C, 'i18n', lang, doc + '.yaml')


def load_store(doc, lang):
    f = store_path(doc, lang)
    return (yaml.safe_load(open(f, encoding='utf-8')) or {}).get('units', {}) if os.path.exists(f) else {}


def save_store(doc, lang, src_lang, units_):
    f = store_path(doc, lang)
    os.makedirs(os.path.dirname(f), exist_ok=True)
    with open(f, 'w', encoding='utf-8') as fh:
        fh.write(f'# Translation of {doc} ({src_lang} → {lang}), made with scripts/i18n/content.py — edit with `apply`, not by hand.\n')
        fh.write(re.sub(r'^(\s+h: )(\d+e\d+)$', r"\1'\2'", yaml.safe_dump({'doc': doc, 'from': src_lang, 'to': lang, 'units': units_}, allow_unicode=True, sort_keys=True, width=100000, default_style=None), flags=re.M))


# ── Commands ────────────────────────────────────────────────────────
def cmd_show(doc, D):
    src_lang, loader, _ = D[doc]
    data = loader(); lang = out_lang(doc, D); store = load_store(doc, lang)
    n = 0
    for path, kind in units(doc, data):
        text = get(data, path)
        done = path in store and store[path]['h'] == H(text)
        if done: continue
        n += 1
        if kind == 'md':
            bs = split_blocks(text)
            print(f'## {path}')
            for i, b in enumerate(bs):
                k = block_kind(b)
                print(f'[{i}] «code»' if k == 'code' else f'[{i}] «image»' if k == 'image' else f'[{i}] {b}')
        else:
            print(f'## {path}\n{text}')
    print(f'-- {n} unit(s) to translate in {doc} ({src_lang} → {lang})', file=sys.stderr)


def parse_translations(txt):
    res, cur, buf = {}, None, []
    for ln in txt.split('\n'):
        m = re.match(r'^@@ (\S+)\s*$', ln)
        if m:
            if cur is not None: res[cur] = '\n'.join(buf).strip('\n')
            cur, buf = m.group(1), []
        elif cur is not None:
            buf.append(ln)
    if cur is not None: res[cur] = '\n'.join(buf).strip('\n')
    return res


def cmd_apply(doc, file, D):
    src_lang, loader, _ = D[doc]
    data = loader(); lang = out_lang(doc, D)
    tr = parse_translations(open(file, encoding='utf-8').read())
    store = load_store(doc, lang); ok = bad = 0; seen = set()
    for path, kind in units(doc, data):
        text = get(data, path)
        if kind == 'md':
            bs = split_blocks(text); parts = {k[len(path) + 1:]: v for k, v in tr.items() if k.startswith(path + '#')}
            if path in tr and not parts: parts = None; whole = tr[path]
            elif not parts: continue
            else: whole = None
            if parts is not None:
                out = []; miss = []
                for i, b in enumerate(bs):
                    if block_kind(b) != 'prose': out.append(b); continue
                    t = parts.get(str(i))
                    if t is None or t == '=': t = b if t == '=' else None
                    if t is None: miss.append(i); out.append(b); continue
                    pr = problems(b, t, kind)
                    if pr: print(f'  ✗ {path}#{i}: {"; ".join(pr)}'); bad += 1; miss.append(i)
                    out.append(t)
                if miss: print(f'  … {path}: {len(miss)} block(s) missing or refused ({miss[:8]}) → not stored'); continue
                dst = join_blocks(out)
            else:
                dst = whole
                if dst != '=':
                    pr = problems(text, dst, kind)
                    if pr: print(f'  ✗ {path}: {"; ".join(pr)}'); bad += 1; continue
        else:
            if path not in tr: continue
            dst = tr[path]
        seen.add(path)
        if dst == '=': dst = text
        if kind == 'text':
            pr = problems(text, dst, kind)
            if pr: print(f'  ✗ {path}: {"; ".join(pr)}'); bad += 1; continue
        store[path] = {'h': H(text), 't': dst}; ok += 1
    unknown = [k for k in tr if k.split('#')[0] not in {p for p, _ in units(doc, data)}]
    if unknown: print('  ? unknown path(s):', unknown[:6])
    save_store(doc, lang, src_lang, store)
    print(f'{doc}: {ok} unit(s) stored, {bad} refused')


def cmd_status(D, only=None):
    tot = done_ = 0
    for doc in sorted(D):
        if only and doc != only: continue
        src_lang, loader, _ = D[doc]
        data = loader(); lang = out_lang(doc, D); store = load_store(doc, lang)
        us = units(doc, data); d = stale = 0; words = dw = 0
        for path, kind in us:
            text = get(data, path); w = len(re.findall(r'\w+', re.sub(FENCED, '', text))); words += w
            if path in store:
                if store[path]['h'] == H(text): d += 1; dw += w
                else: stale += 1
        tot += words; done_ += dw
        print(f'{doc:34} {src_lang}→{lang}  {d:4}/{len(us):4} units  {dw:6}/{words:6} words  {100 * dw // max(words, 1):3}%' + (f'  ({stale} stale)' if stale else ''))
    print(f'TOTAL {done_}/{tot} words ({100 * done_ // max(tot, 1)}%)')


def main():
    D = docs(); a = sys.argv[1:]
    if not a or a[0] == 'docs':
        for k, (l, ld, f) in D.items(): print(f'{k:34} {l}  {len(units(k, ld()))} units')
    elif a[0] == 'show': cmd_show(a[1], D)
    elif a[0] == 'apply': cmd_apply(a[1], a[2], D)
    elif a[0] == 'status': cmd_status(D, a[1] if len(a) > 1 else None)
    else: print(__doc__)


if __name__ == '__main__':
    main()

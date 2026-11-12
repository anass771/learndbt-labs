#!/usr/bin/env python3
"""Convert the dbt-bible book (LaTeX, reference/dbt-bible) into LearnDBT Labs content.

One book chapter = one module (content/modules/cNN-*.yaml):
  * every \\section becomes a lesson (text, code, diagrams, pedagogical boxes as callouts),
    the text before the first section becomes an "Overview" lesson, the chapter summary its own lesson;
  * the "Check yourself" quiz + its answer box become the module quiz (all 7 exam formats);
  * labs come from scripts/book/labs/cNN.yaml (steps reuse the book's lab boxes, plus automatic checks).
The three mock exams (chapters 28-33) become content/mock-exams.yaml.

Usage:  python3 scripts/book/convert.py            # every chapter listed in CHAPTERS
        python3 scripts/book/convert.py 0 1 2      # only these chapters (+ always the mock exams if 28 is given)
Needs pandoc. Run scripts/book/figures.py first for the diagrams.
"""
from __future__ import annotations

import re
import subprocess
import sys
import textwrap
from dataclasses import dataclass, field
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "reference/dbt-bible"
OUT = ROOT / "content/modules"
LABS = Path(__file__).resolve().parent / "labs"
_CP = Path(__file__).resolve().parent / "checkpoints.json"
CHECKPOINTS: dict = __import__("json").loads(_CP.read_text()) if _CP.exists() else {}

# ── Chapter catalogue ────────────────────────────────────────────────────────────
# (number, file, module id, part, level, skills)
CHAPTERS = [
    (0, "part0/ch00-start-here", "c00-start-here", 0, "beginner", ["data-foundations"]),
    (1, "part1/ch01-data-world", "c01-data-world", 1, "beginner", ["data-foundations"]),
    (2, "part1/ch02-command-line", "c02-command-line", 1, "beginner", ["unix"]),
    (3, "part1/ch03-git", "c03-git", 1, "beginner", ["git"]),
    (4, "part1/ch04-sql", "c04-sql", 1, "beginner", ["sql"]),
    (5, "part1/ch05-yaml-jinja-python", "c05-yaml-jinja-python", 1, "beginner", ["yaml", "python", "jinja-macros"]),
    (6, "part2/ch06-first-project", "c06-first-project", 2, "beginner", ["dbt-fundamentals"]),
    (7, "part2/ch07-models-sources-dag", "c07-models-sources-dag", 2, "intermediate", ["models-dag", "sources"]),
    (8, "part2/ch08-materializations", "c08-materializations", 2, "intermediate", ["materializations"]),
    (9, "part2/ch09-modularity-refactoring", "c09-modularity-refactoring", 2, "intermediate", ["modularity"]),
    (10, "part2/ch10-configuration", "c10-configuration", 2, "intermediate", ["configuration"]),
    (11, "part2/ch11-jinja-macros-packages", "c11-jinja-macros-packages", 2, "intermediate", ["jinja-macros", "packages"]),
    (12, "part2/ch12-seeds-analyses", "c12-seeds-analyses", 2, "intermediate", ["seeds-snapshots"]),
    (13, "part2/ch13-snapshots", "c13-snapshots", 2, "intermediate", ["seeds-snapshots"]),
    (14, "part2/ch14-incremental-microbatch", "c14-incremental-microbatch", 2, "advanced", ["incremental"]),
    (15, "part2/ch15-python-models", "c15-python-models", 2, "advanced", ["python-models"]),
    (16, "part2/ch16-commands-selection", "c16-commands-selection", 2, "intermediate", ["commands-selection"]),
    (17, "part3/ch17-governance", "c17-governance", 3, "advanced", ["governance"]),
    (18, "part4/ch18-data-tests", "c18-data-tests", 4, "intermediate", ["testing"]),
    (19, "part4/ch19-unit-tests", "c19-unit-tests", 4, "advanced", ["testing"]),
    (20, "part5/ch20-documentation", "c20-documentation", 5, "intermediate", ["documentation"]),
    (21, "part5/ch21-freshness-exposures", "c21-freshness-exposures", 5, "intermediate", ["sources", "documentation"]),
    (22, "part6/ch22-debugging", "c22-debugging", 6, "advanced", ["debugging"]),
    (23, "part6/ch23-pipelines-clone", "c23-pipelines-clone", 6, "advanced", ["debugging", "state-artifacts"]),
    (24, "part7/ch24-state-defer-retry", "c24-state-defer-retry", 7, "advanced", ["state-artifacts"]),
    (25, "part7/ch25-environments-ci", "c25-environments-ci", 7, "advanced", ["cicd"]),
    (26, "part8/ch26-capstone", "c26-capstone", 8, "advanced", ["models-dag", "testing", "governance", "cicd"]),
    (27, "part9/ch27-exam-strategy", "c27-exam-strategy", 9, "advanced", ["commands-selection"]),
]
# Mock exams: (questions chapter, answers chapter, exam id)
MOCKS = [(28, 29, "mock-1"), (30, 31, "mock-2"), (32, 33, "mock-3")]

# Skills used to tag mock-exam questions, by objective.
OBJECTIVE_SKILLS = {
    "1.1": "sources", "1.2": "materializations", "1.3": "modularity", "1.4": "commands-selection", "1.5": "models-dag",
    "1.6": "configuration", "1.7": "packages", "1.8": "python-models", "1.9": "configuration", "1.10": "seeds-snapshots",
    "1.11": "incremental", "1.12": "commands-selection", "1.13": "commands-selection", "1.14": "incremental",
    "2.1": "governance", "2.2": "governance", "2.3": "governance", "3.1": "debugging", "3.2": "debugging",
    "3.3": "debugging", "3.4": "debugging", "3.5": "debugging", "4.1": "state-artifacts", "4.2": "state-artifacts",
    "5.1": "testing", "5.2": "testing", "5.3": "testing", "6.1": "documentation", "6.2": "sources",
    "7.1": "state-artifacts", "7.2": "state-artifacts", "CP0-SQL": "sql", "CP0-GIT": "git", "CP0-CLI": "unix",
    "CP0-YAML": "yaml", "CP0-JINJA": "jinja-macros", "CP0-PY": "python", "CP0-DATA": "data-foundations",
}
KNOWN_OBJECTIVES = set(OBJECTIVE_SKILLS)

CODE_ENVS = {"bashcode": "bash", "sqlcode": "sql", "dbtcode": "sql", "jinjacode": "jinja", "yamlcode": "yaml",
             "pycode": "python", "plaincode": "text", "outputcode": "text", "csvcode": "text", "jsoncode": "json"}
BOXES = {"whybox": ("WHY", "Why this matters"), "ideabox": ("IDEA", "The idea in 3 sentences"),
         "labbox": ("LAB", "Hands-on lab"), "trapbox": ("TRAP", "Exam trap"), "tipbox": ("TIP", "Tip"),
         "deepbox": ("DEEP", "Going deeper (optional)"), "analogybox": ("ANALOGY", "Analogy"),
         "exambox": ("OBJECTIVES", "Exam objectives covered in this chapter"), "dbtbox": ("DBT", "Where you will meet this in dbt"),
         "summarybox": ("SUMMARY", "Chapter summary")}


# ── Small LaTeX helpers ──────────────────────────────────────────────────────────
def read_chapter(rel: str) -> str:
    text = (BOOK / "parts" / (rel + ".tex")).read_text(encoding="utf-8")
    return re.sub(r"\\input\{([^}]+)\}", lambda m: (BOOK / (m.group(1) + ".tex")).read_text(encoding="utf-8"), text)


def group(tex: str, start: int) -> tuple[str, int]:
    """Balanced {...} group starting at tex[start] == '{'. Returns (content, index after the group)."""
    assert tex[start] == "{", tex[start:start + 30]
    depth = 0
    i = start
    while i < len(tex):
        c = tex[i]
        if c == "\\":
            i += 2
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return tex[start + 1:i], i + 1
        i += 1
    raise ValueError("unbalanced group")


def replace_macro(tex: str, name: str, nargs: int, fn) -> str:
    """Replace \\name{a}{b}… (balanced braces) with fn(*args)."""
    out, i = [], 0
    pat = re.compile(r"\\" + name + r"(?![A-Za-z])\s*")
    while True:
        m = pat.search(tex, i)
        if not m:
            out.append(tex[i:])
            return "".join(out)
        j = m.end()
        args = []
        ok = True
        for _ in range(nargs):
            while j < len(tex) and tex[j] in " \t":
                j += 1
            if j >= len(tex) or tex[j] != "{":
                ok = False
                break
            a, j = group(tex, j)
            args.append(a)
        out.append(tex[i:m.start()])
        out.append(fn(*args) if ok else tex[m.start():m.end()])
        i = j if ok else m.end()


def strip_comments(tex: str) -> str:
    return "\n".join(re.sub(r"(?<!\\)%.*$", "", line) if not line.lstrip().startswith("%") else "" for line in tex.split("\n"))


ESCAPES = {"-{}-": "--", r"\textasciitilde{}": "~", r"\textasciitilde": "~", r"\_": "_", r"\&": "&", r"\%": "%", r"\$": "$", r"\#": "#",
           r"\{": "{", r"\}": "}", r"\textbackslash{}": "\\", r"\textbackslash": "\\", r"\ldots": "…", r"\dots": "…", r"\,": " ", "{}": ""}


def unescape(tex: str) -> str:
    for a, b in ESCAPES.items():
        tex = tex.replace(a, b)
    return tex


def plain(tex: str) -> str:
    """Very small LaTeX → markdown-ish text for short strings (titles, labels, objectives)."""
    tex = re.sub(r"\\ref\{([^}]+)\}", lambda m: LABELS[m.group(1)].number if m.group(1) in LABELS else "?", tex)
    tex = math(tex)
    tex = re.sub(r"(?<!\\)~", " ", tex)                      # non-breaking spaces
    for name in ("code", "texttt", "key"):
        tex = replace_macro(tex, name, 1, lambda a: "`" + unescape(a) + "`")
    for name in ("textbf", "emph", "textit", "textsf", "underline"):
        tex = replace_macro(tex, name, 1, lambda a: a)
    tex = replace_macro(tex, "term", 2, lambda en, fr: en)
    tex = replace_macro(tex, "objective", 1, lambda a: "")
    tex = unescape(tex)
    parts = re.split(r"(`[^`]*`)", tex)                       # dashes and quotes outside code only
    for i in range(0, len(parts), 2):
        parts[i] = parts[i].replace("---", "—").replace("--", "–").replace("``", "“").replace("\'\'", "”").replace("''", "”")
    return re.sub(r"\s+", " ", "".join(parts)).strip()


# ── Labels and cross references ──────────────────────────────────────────────────
@dataclass
class Target:
    number: str
    kind: str          # chapter | section | subsection | appendix
    module: str = ""
    lesson: str = ""


def build_labels() -> dict[str, Target]:
    labels: dict[str, Target] = {}
    for num, rel, mid, *_ in CHAPTERS + [(n, f"part9/{f}", f"mock", 9, "", []) for n, f in
                                         [(28, "ch28-mock1"), (29, "ch29-mock1-answers"), (30, "ch30-mock2"),
                                          (31, "ch31-mock2-answers"), (32, "ch32-mock3"), (33, "ch33-mock3-answers")]]:
        tex = strip_comments(read_chapter(rel))
        sec = sub = 0
        last = Target(str(num), "chapter", mid, "")
        for m in re.finditer(r"\\(chapter|section|subsection)(\*?)\{|\\label\{([^}]+)\}", tex):
            if m.group(1) == "chapter":
                last = Target(str(num), "chapter", mid, "")
            elif m.group(1) == "section" and not m.group(2):
                sec += 1
                sub = 0
                last = Target(f"{num}.{sec}", "section", mid, f"{mid[:3]}-s{sec:02d}")
            elif m.group(1) == "subsection" and not m.group(2):
                sub += 1
                last = Target(f"{num}.{sec}.{sub}", "subsection", mid, f"{mid[:3]}-s{sec:02d}")
            elif m.group(3):
                labels[m.group(3)] = last
    for lab, title in [("app:cheatsheets", "A"), ("app:coverage", "B"), ("app:glossary", "C")]:
        labels[lab] = Target(title, "appendix")
    return labels


LABELS: dict[str, Target] = {}


def resolve_refs(tex: str) -> str:
    def link(kind_word: str, label: str) -> str:
        t = LABELS.get(label)
        if not t:
            return f"{kind_word} ??"
        text = f"{kind_word} {t.number}".strip()
        if t.lesson:
            return f"\\href{{/app/lessons/{t.lesson}}}{{{text}}}"
        if t.module and t.module != "mock":
            return f"\\href{{/app/modules/{t.module}}}{{{text}}}"
        return text
    # "Section~\ref{x}", "Chapter~\ref{x}", "Appendix~\ref{x}", "Sections~\ref{a} and~\ref{b}"
    tex = re.sub(r"(Section|Chapter|Appendix|Part|Parts|Sections|Chapters)~\\ref\{([^}]+)\}",
                 lambda m: link(m.group(1), m.group(2)), tex)
    tex = re.sub(r"\\ref\{([^}]+)\}", lambda m: link("", m.group(1)), tex)
    tex = re.sub(r"\\pageref\{[^}]+\}", "", tex)
    return tex


# ── Block extraction (code, figures, boxes) ──────────────────────────────────────
@dataclass
class Chapter:
    num: int
    mid: str
    code: list = field(default_factory=list)       # (lang, title, text)
    labboxes: list = field(default_factory=list)   # raw LaTeX of every lab box, in order
    fig: int = 0


def extract_code(tex: str, ch: Chapter) -> str:
    names = "|".join(CODE_ENVS)
    pat = re.compile(r"\\begin\{(" + names + r")\}(\[(?:[^\[\]]|\{[^}]*\})*\])?[ \t]*\n?(.*?)\\end\{\1\}", re.S)

    def sub(m):
        env, opts, body = m.group(1), m.group(2) or "", m.group(3)
        title = ""
        t = re.search(r"title=(\{(?:[^{}]|\{[^}]*\})*\}|[^,\]]+)", opts)
        if t:
            title = plain(t.group(1)[1:-1] if t.group(1).startswith("{") else t.group(1))
        if env == "outputcode" and not title:
            title = "Result"
        body = textwrap.dedent(body.rstrip()).strip("\n")
        ch.code.append((CODE_ENVS[env], title, body))
        return f"\n\nCODEBLOCKPH{len(ch.code) - 1}X\n\n"
    return pat.sub(sub, tex)


def extract_figures(tex: str, ch: Chapter, stem: str) -> str:
    def sub(m):
        ch.fig += 1
        return f"\n\nFIGUREPH{stem}-{ch.fig}X\n\n"
    return re.sub(r"\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}", sub, tex, flags=re.S)


def mark_boxes(tex: str, ch: Chapter) -> str:
    """Replace pedagogical boxes with BOXOPEN…/BOXCLOSE markers; lab boxes are also recorded."""
    # Iterative replacement keeps it simple: labbox first (needs the title argument)
    res, i = [], 0
    s = tex
    while True:
        m = re.search(r"\\begin\{labbox\}(\[[^\]]*\])?", s[i:])
        if not m:
            res.append(s[i:])
            break
        a = i + m.start()
        b = i + m.end()
        title, after = group(s, b)
        end = s.index("\\end{labbox}", after)
        body = s[after:end]
        ch.labboxes.append({"title": plain(title), "body": body})
        res.append(s[i:a])
        res.append(f"\n\nBOXOPENLAB{len(ch.labboxes)}X\n\n{body}\n\nBOXCLOSEX\n\n")
        i = end + len("\\end{labbox}")
    s = "".join(res)
    for env, (kind, title) in BOXES.items():
        if env == "labbox":
            continue
        s = re.sub(r"\\begin\{" + env + r"\}(\[[^\]]*\])?", f"\n\nBOXOPEN{kind}X\n\n", s)
        s = s.replace("\\end{" + env + "}", "\n\nBOXCLOSEX\n\n")
    return s



# ── LaTeX → Markdown through pandoc ──────────────────────────────────────────────
def tabular_cols(spec: str) -> str:
    spec = re.sub(r"[><@!]\{(?:[^{}]|\{[^}]*\})*\}", "", spec)
    spec = re.sub(r"[pmb]\{[^}]*\}", "l", spec)
    spec = re.sub(r"\*\{(\d+)\}\{([^}]*)\}", lambda m: m.group(2) * int(m.group(1)), spec)
    cols = re.findall(r"[lcrXLCRS]", spec)
    return "l" * max(1, len(cols))


INLINE: list[str] = []


def inline_code(a: str) -> str:
    """Inline code is kept out of pandoc (which would turn -- into dashes and escape characters)."""
    a = re.sub(r"\\underline\{\\hspace\{[^}]*\}\}", "______", a)
    a = a.replace("\\textbar{}", "|").replace("\\textbar", "|")
    a = unescape(a).replace("-{}-", "--").replace("{}", "").replace("\\allowbreak", "").replace("\\-", "").replace("\\ ", " ")
    a = re.sub(r"\\(textit|emph|textbf)\{([^}]*)\}", r"\2", a)
    INLINE.append(a)
    return f"ICPH{len(INLINE) - 1}X"


def restore_inline(md: str) -> str:
    def sub(m):
        code = INLINE[int(m.group(1))]
        ticks = "``" if "`" in code else "`"
        pad = " " if code.startswith("`") or code.endswith("`") else ""
        return f"{ticks}{pad}{code}{pad}{ticks}"
    return re.sub(r"ICPH(\d+)X", sub, md)


MATH = {r"\rightarrow": "→", r"\Rightarrow": "⇒", r"\leftarrow": "←", r"\to": "→", r"\geq": "≥", r"\ge": "≥",
        r"\leq": "≤", r"\le": "≤", r"\times": "×", r"\neq": "≠", r"\pm": "±", r"\approx": "≈", r"\sim": "~",
        r"\cdot": "·", r"\infty": "∞", r"\ldots": "…", r"\%": "%", r"\,": " "}


def math(tex: str) -> str:
    def sub(m):
        x = m.group(1)
        for a, b in sorted(MATH.items(), key=lambda kv: -len(kv[0])):
            x = x.replace(a, b)
        return re.sub(r"[{}]", "", x).replace("\\", "")
    return re.sub(r"(?<!\\)\$([^$\n]{1,60}?)(?<!\\)\$", sub, tex)


def preprocess(tex: str) -> str:
    tex = math(resolve_refs(tex))
    tex = replace_macro(tex, "term", 2, lambda en, fr: f"\\textbf{{{en}}} \\emph{{(FR: {fr})}}")
    for name in ("code", "key", "texttt"):
        tex = replace_macro(tex, name, 1, inline_code)
    tex = replace_macro(tex, "objective", 1, lambda a: f"\\textbf{{EXAM {a}}}")
    tex = replace_macro(tex, "labtag", 1, lambda a: f"\\textbf{{Exam objectives:}} {a}\n\n")
    tex = replace_macro(tex, "mockreview", 1, lambda a: f"\n\n\\textbf{{Review:}} {a}\n\n")
    tex = replace_macro(tex, "makecell", 1, lambda a: a.replace("\\\\", " "))
    tex = replace_macro(tex, "rule", 2, lambda a, b: "\\_\\_\\_\\_")
    tex = re.sub(r"\\underline\{\\hspace\{[^}]*\}\}", "\\\\_\\\\_\\\\_\\\\_\\\\_\\\\_", tex)
    tex = tex.replace("``", "“").replace("''", "”")             # LaTeX quotes (inline code is already set aside)
    tex = re.sub(r"\\(hspace|vspace)\*?\{[^}]*\}", " ", tex)
    tex = tex.replace("\\done", "✓").replace("\\checkbox", "☐").replace("\\newline", " ")
    tex = re.sub(r"\\fa[A-Z][A-Za-z]*(\{\})?", "", tex)
    tex = re.sub(r"\\(small|footnotesize|scriptsize|normalsize|large|Large|raggedright|centering|medskip|smallskip|bigskip|noindent|par\b|nopagebreak|clearpage|newpage|begingroup|endgroup|sffamily|bfseries)\b", " ", tex)
    tex = re.sub(r"\\renewcommand\{\\arraystretch\}\{[^}]*\}", "", tex)
    tex = re.sub(r"\\begin\{(center|multicols|minipage|flushleft|flushright)\}(\{[^}]*\})*(\[[^\]]*\])?", "", tex)
    tex = re.sub(r"\\end\{(center|multicols|minipage|flushleft|flushright)\}", "", tex)
    tex = re.sub(r"\\begin\{(itemize|enumerate|description)\}\[[^\]]*\]", r"\\begin{\1}", tex)
    tex = re.sub(r"\\item\[([^\]]*)\]", r"\\item \\textbf{\1}", tex)
    # tabularx / longtable → plain tabular that pandoc understands
    for env in ("tabularx", "longtable", "tabular"):
        res, i = [], 0
        s = tex
        while True:
            m = re.compile(r"\\begin\{" + env + r"\}").search(s, i)
            if not m:
                res.append(s[i:])
                break
            j = m.end()
            if env == "tabularx":
                _, j = group(s, j)
            if s[j] == "[":
                j = s.index("]", j) + 1
            spec, j = group(s, j)
            res.append(s[i:m.start()])
            res.append("\\begin{tabular}{" + tabular_cols(spec) + "}")
            i = j
        tex = "".join(res).replace("\\end{" + env + "}", "\\end{tabular}")
    tex = re.sub(r"\\(endhead|endfirsthead|endfoot|endlastfoot)", "", tex)
    tex = re.sub(r"\\multicolumn\{(\d+)\}\{[^}]*\}", r"\\multicolumn{\1}{l}", tex)
    tex = re.sub(r"\\color\{[^}]*\}", "", tex)
    tex = replace_macro(tex, "textcolor", 2, lambda c, a: a)
    tex = replace_macro(tex, "colorbox", 2, lambda c, a: a)
    tex = replace_macro(tex, "textsf", 1, lambda a: a)
    tex = replace_macro(tex, "paragraph", 1, lambda a: f"\\textbf{{{a}}} ")
    return tex



def pandoc(tex: str) -> str:
    r = subprocess.run(["pandoc", "-f", "latex+raw_tex-smart", "-t", "gfm-raw_html", "--wrap=none"], input=tex, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr[:500])
    return r.stdout


def fence(lang: str, title: str, body: str) -> str:
    ticks = "````" if "```" in body else "```"
    head = f"**{title}**\n\n" if title and title != "Result" else ("*Result*\n\n" if title == "Result" else "")
    return f"{head}{ticks}{lang}\n{body}\n{ticks}"


def postprocess(md: str, ch: Chapter, lab_links: dict[int, tuple[str, str]]) -> str:
    md = restore_inline(md)
    # Code and figures
    md = re.sub(r"^[ \t]*CODEBLOCKPH(\d+)X[ \t]*$", lambda m: fence(*ch.code[int(m.group(1))]), md, flags=re.M)
    md = re.sub(r"CODEBLOCKPH(\d+)X", lambda m: "`" + ch.code[int(m.group(1))][2].replace("\n", " ") + "`", md)
    md = re.sub(r"^[ \t]*FIGUREPH([\w-]+)X[ \t]*$", lambda m: f"![Diagram](/book/figs/{m.group(1)}.svg)", md, flags=re.M)
    # Boxes → callouts (blockquotes), nesting aware
    lines, depth, out = md.split("\n"), 0, []
    for line in lines:
        s = line.strip()
        mq = re.fullmatch(r"BOXOPENQUIZX(.*)", s)
        if mq:
            out.append("> " * depth + f"> [!EXAMPLE|{mq.group(1)}]")
            depth += 1
            continue
        m = re.fullmatch(r"BOXOPEN([A-Z]+?)(\d*)X", s)
        if m:
            kind, n = m.group(1), m.group(2)
            if kind == "LAB" and n:
                box = ch.labboxes[int(n) - 1]
                head = f"[!LAB|Hands-on lab: {box['title']}]"
            else:
                head = f"[!{kind}]"
            out.append("> " * depth + "> " + head)
            depth += 1
            if kind == "LAB" and n and int(n) in lab_links and lab_links[int(n)][0] == "@sql":
                out.append("> " * depth + "**Do it on the platform:** the practice lab at the end of this lesson runs these queries on the practice database, in your browser. The instructions below are the book's.")
                out.append("> " * depth)
            elif kind == "LAB" and n and int(n) in lab_links:
                lab_id, step = lab_links[int(n)]
                out.append("> " * depth + f"**Do it on the platform:** [open the lab]({'/app/labs/' + lab_id}){f' — {step}' if step else ''}. The instructions below are the book's.")
                out.append("> " * depth)
            continue
        if s == "BOXCLOSEX":
            depth = max(0, depth - 1)
            out.append("")
            continue
        out.append(("> " * depth + line).rstrip() if depth else line)
    md = "\n".join(out)
    md = re.sub(r"\n{3,}", "\n\n", md)
    return md.strip() + "\n"


def to_markdown(tex: str, ch: Chapter, lab_links=None) -> str:
    return postprocess(pandoc(preprocess(tex)), ch, lab_links or {})


# ── Lessons ──────────────────────────────────────────────────────────────────────
def minutes(md: str) -> int:
    words = len(re.findall(r"\w+", md))
    codes = md.count("```")
    return max(5, int(round((words / 170 + codes * 0.4) / 5.0)) * 5)


def split_sections(body: str):
    """Yields (title, starred, tex) for the intro and every \\section."""
    parts = re.split(r"(\\section\*?\{)", body)
    intro = parts[0]
    yield None, False, intro
    i = 1
    while i < len(parts):
        starred = parts[i].startswith("\\section*")
        rest = parts[i + 1]
        title, j = group("{" + rest, 0)
        tex = rest[j - 1:]
        tex = re.sub(r"^\s*\\label\{[^}]+\}", "", tex)
        yield title, starred, tex
        i += 2


# ── Quizzes ──────────────────────────────────────────────────────────────────────
TYPE_MAP = [("multiple choice", "single"), ("multiple select", "multiple"), ("domc", "domc"), ("matching", "matching"),
            ("hotspot", "hotspot"), ("build list", "ordering"), ("fill in the blank", "fill")]


def top_items(tex: str, env: str) -> list[str]:
    """Top-level \\item chunks of the first \\begin{env}…\\end{env} (nested lists kept inside items)."""
    m = re.search(r"\\begin\{" + env + r"\}", tex)
    if not m:
        return []
    i, depth, items, cur = m.end(), 0, [], None
    tok = re.compile(r"\\begin\{(\w+)\}|\\end\{(\w+)\}|\\item\b")
    while True:
        t = tok.search(tex, i)
        if not t:
            break
        if t.group(1):
            depth += 1
        elif t.group(2):
            if depth == 0 and t.group(2) == env:
                if cur is not None:
                    items.append(tex[cur:t.start()])
                return items
            depth -= 1
        elif depth == 0:
            if cur is not None:
                items.append(tex[cur:t.start()])
            cur = t.end()
        i = t.end()
    return items


def env_body(tex: str, env: str) -> str | None:
    m = re.search(r"\\begin\{" + env + r"\}(.*?)\\end\{" + env + r"\}", tex, re.S)
    return m.group(1) if m else None


def md_inline(tex: str, ch: Chapter) -> str:
    return to_markdown(tex, ch).strip()


def letters(s: str) -> list[int]:
    return [ord(c.upper()) - 65 for c in re.findall(r"\b([A-Ha-h])\b", s)]


def all_envs(tex: str, env: str) -> list[tuple[int, int, str]]:
    r"""(start, end, inner) of every top-level \begin{env}…\end{env} (nesting of the same env handled)."""
    res, i = [], 0
    while True:
        m = re.compile(r"\\begin\{" + env + r"\}(\[[^\]]*\])?").search(tex, i)
        if not m:
            return res
        depth, j = 1, m.end()
        tok = re.compile(r"\\begin\{" + env + r"\}|\\end\{" + env + r"\}")
        while depth:
            t = tok.search(tex, j)
            depth += 1 if t.group(0).startswith("\\begin") else -1
            j = t.end()
        res.append((m.start(), j, tex[m.end():t.start()]))
        i = j


def table_rows(tex: str) -> list[list[str]]:
    m = re.search(r"\\begin\{(tabularx|tabular|longtable)\}", tex)
    if not m:
        return []
    j = m.end()
    if m.group(1) == "tabularx":
        _, j = group(tex, j)
    spec, j = group(tex, j)
    end = tex.index("\\end{" + m.group(1) + "}", j)
    body = re.sub(r"\\(toprule|midrule|bottomrule|hline)", "", tex[j:end])
    rows = [r for r in re.split(r"\\\\(?:\[[^\]]*\])?", body) if r.strip()]
    return [[c.strip() for c in r.split("&")] for r in rows]


NUM = re.compile(r"^\s*(?:\\textbf\{)?\(?(\d+)[.)]\)?\}?\\?\s*")
LET = re.compile(r"^\s*(?:\\textbf\{)?\(?([A-Ha-h])[.)]\)?\}?\\?\s*")


def parse_question(item: str, ch: Chapter) -> dict:
    m = re.match(r"\s*(?:\{\[([^\]]+)\]\}|(?:\\textsf\{)?\\textbf\{\[([^\]]+)\]\}\}?)(?:\\enspace)?\s*", item)
    label = (m.group(1) or m.group(2)) if m else "Multiple choice"
    body = item[m.end():] if m else item
    norm = label.lower().replace("---", "—").replace("--", "—")
    qtype = next((t for k, t in TYPE_MAP if norm.startswith(k)), "single")
    q: dict = {"type": qtype}
    prompt_tex = body
    choices = []
    for a_, b_, inner in all_envs(body, "choices")[:1]:
        choices = top_items("\\begin{choices}" + inner + "\\end{choices}", "choices")
        prompt_tex = body[:a_] + body[b_:]
    if qtype == "hotspot":
        code_ids = [int(x) for x in re.findall(r"CODEBLOCKPH(\d+)X", prompt_tex)]
        if code_ids:
            def is_numbered(i):
                return all(re.match(r"\s*\d+\b", l) for l in ch.code[i][2].split("\n") if l.strip())
            pick = next((i for i in code_ids if is_numbered(i)), None)
            if pick is None:
                pick = next((i for i in code_ids if ch.code[i][1] != "Result" and not ch.code[i][1].lower().startswith("terminal")), code_ids[0])
            code_ids = [pick]
            lines = ch.code[code_ids[-1]][2].split("\n")
            numbered = all(re.match(r"\s*\d+\b", l) for l in lines if l.strip())
            q["options"] = [l.rstrip() for l in lines if l.strip()] if numbered else [f"{i + 1:<2} {l.rstrip()}" for i, l in enumerate(lines)]
            prompt_tex = prompt_tex.replace(f"CODEBLOCKPH{code_ids[-1]}X", "")
        elif choices:
            q["options"] = [md_inline(c, ch) for c in choices]
    elif qtype == "matching":
        lefts, rights, stem = [], [], prompt_tex
        enums = all_envs(prompt_tex, "enumerate")
        rows = table_rows(prompt_tex)
        if len(enums) == 1 and choices:
            lefts = top_items("\\begin{enumerate}" + enums[0][2] + "\\end{enumerate}", "enumerate")
            rights = choices
            stem = prompt_tex[:enums[0][0]]
        elif len(enums) >= 2:
            lefts = top_items("\\begin{enumerate}" + enums[0][2] + "\\end{enumerate}", "enumerate")
            rights = top_items("\\begin{enumerate}" + enums[1][2] + "\\end{enumerate}", "enumerate")
            cut = min(prompt_tex.find("\\begin{multicols}") if "\\begin{multicols}" in prompt_tex else enums[0][0],
                      re.search(r"\\begin\{tabular", prompt_tex).start() if re.search(r"\\begin\{tabular", prompt_tex) else enums[0][0], enums[0][0])
            stem = prompt_tex[:cut]
        elif rows and any(NUM.match(r[0]) for r in rows):
            for r in rows:
                if len(r) >= 1 and NUM.match(r[0]):
                    lefts.append(NUM.sub("", r[0], count=1))
                if len(r) >= 2 and LET.match(r[1]):
                    rights.append(LET.sub("", r[1], count=1))
            stem = prompt_tex[:re.search(r"\\begin\{(tabularx|tabular|longtable)\}", prompt_tex).start()]
        else:
            parts = re.split(r"\s*(?:---\s*)?(?=\(a\))", prompt_tex, maxsplit=1)
            lm = re.split(r"\((\d+)\)\s*", parts[0])
            stem = lm[0]
            lefts = [x.strip().rstrip(",;").strip() for x in lm[2::2]]
            if len(parts) > 1:
                rm = re.split(r"\(([a-h])\)\s*", parts[1])
                rights = [x.strip().rstrip(",;.").strip() for x in rm[2::2]]
        q["options"] = [md_inline(x, ch) for x in lefts]
        q["extra"] = {"right": [md_inline(x, ch) for x in rights]}
        prompt_tex = stem
    elif qtype == "ordering":
        enums = all_envs(prompt_tex, "enumerate") + all_envs(prompt_tex, "itemize")
        if choices:
            items = choices
        elif enums:
            items = top_items("\\begin{enumerate}" + enums[0][2] + "\\end{enumerate}", "enumerate")
            prompt_tex = prompt_tex[:enums[0][0]] + prompt_tex[enums[0][1]:]
        elif re.search(r"\(a\)", prompt_tex):
            parts = re.split(r"\(([a-h])\)\s*", prompt_tex)
            items = [x.strip().rstrip(";.,").strip() for x in parts[2::2]]
            prompt_tex = parts[0]
        else:  # "… them: \code{SELECT}, \code{FROM}, …"
            mm = re.search(r":\s*((?:\\code\{[^}]*\}[,.\s]*(?:and\s*)?)+)\s*$", prompt_tex.strip(), re.S)
            items = re.findall(r"\\code\{([^}]*)\}", mm.group(1)) if mm else []
            items = ["\\code{" + x + "}" for x in items]
            if mm:
                prompt_tex = prompt_tex.strip()[:mm.start(1)]
        q["options"] = [md_inline(x, ch) for x in items]
    elif choices:
        q["options"] = [md_inline(c, ch) for c in choices]
    q["prompt"] = md_inline(prompt_tex, ch)
    return q


def norm_item(s: str) -> str:
    return re.sub(r"[`*_\s]+", " ", s).strip().lower()


def apply_answer(q: dict, ans_tex: str, ch: Chapter) -> None:
    m = re.match(r"\s*\\textbf\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}", ans_tex)
    key = plain(m.group(1)) if m else ""
    rest = ans_tex[m.end():] if m else ans_tex
    if not m:  # answer given as leading code values: "\code{a}, \code{b}. Explanation"
        mm = re.match(r"\s*((?:\\code\{(?:[^{}]|\{[^{}]*\})*\}\s*,?\s*)+)\.", ans_tex)
        if mm:
            key, rest, m = plain(mm.group(1)), ans_tex[mm.end():], mm
    t = q["type"]
    n = len(q.get("options", []))
    if t == "single":
        q["answer"] = letters(key)[:1]
    elif t == "multiple":
        q["answer"] = sorted(set(letters(key)))
    elif t == "domc":
        pairs = re.findall(r"\b([A-H])\s*[:=]?\s*[-–—]?\s*(YES|NO|Yes|No|Y|N)\b", key)
        if pairs:
            ans = [0] * n
            for letter, yn in pairs:
                if ord(letter) - 65 < n:
                    ans[ord(letter) - 65] = 1 if yn.upper() in ("YES", "Y") else 0
        else:
            ans = [1 if x.upper() == "YES" else 0 for x in re.findall(r"\b(YES|NO|Yes|No)\b", key)]
        q["answer"] = ans
    elif t == "hotspot":
        mm = re.search(r"(\d+)", key)
        line = int(mm.group(1)) if mm else 1
        idx = next((i for i, o in enumerate(q.get("options", [])) if re.match(rf"\s*{line}\b", o)), line - 1)
        if not mm and letters(key):
            idx = letters(key)[0]
        q["answer"] = [idx]
    elif t == "ordering":
        toks = [x.strip(" .`") for x in re.split(r"\s*(?:,|→|->|then|\s)\s*", key) if x.strip(" .`")]
        if toks and all(re.fullmatch(r"[A-Ha-h]", x) for x in toks):
            q["answer"] = [ord(x.lower()) - 97 for x in toks]
        elif toks and all(x.isdigit() for x in toks):
            q["answer"] = [int(x) - 1 for x in toks]
        else:
            names = [norm_item(o) for o in q.get("options", [])]
            parts = [norm_item(x) for x in re.split(r"\s*(?:,|→|->)\s*", key.rstrip(". "))]
            q["answer"] = [names.index(p) for p in parts if p in names]
    elif t == "matching":
        pairs = re.findall(r"(\d+)\s*[-–—:→]\s*\(?([A-Ha-h])\)?", key)
        ans = [-1] * n
        for a_, b_ in pairs:
            if int(a_) - 1 < n:
                ans[int(a_) - 1] = ord(b_.lower()) - 97
        q["answer"] = ans
    elif t == "fill":
        nblanks = max(1, len(re.findall(r"(?:\\?_){3,}", q.get("prompt", ""))))
        groups = [g.strip(" .`") for g in re.split(r"\s*[,;]\s*", key.strip(" .")) if g.strip(" .`")] if nblanks > 1 else [key.strip(" .")]
        if len(groups) != nblanks:
            groups = [key.strip(" .")]
        blanks = [[a.strip(" .`") for a in re.split(r"\s+or\s+|\s*/\s*", g) if a.strip(" .`")] for g in groups]
        q["answer"] = []
        q.setdefault("extra", {})["blanks"] = blanks
    q["explanation"] = md_inline(rest, ch) if rest.strip() else ""
    if not m:
        q["explanation"] = md_inline(ans_tex, ch)


def build_quiz(num: int, mid: str, quiz_parts: list, ans_parts: list, ch: Chapter, skills, objectives) -> dict | None:
    items = [i for q in quiz_parts for i in top_items(q, "questions")]
    answers = [a for t in ans_parts for a in top_items(t, "answers")]
    if not items:
        return None
    qs = []
    for i, item in enumerate(items):
        q = parse_question(item, ch)
        if i < len(answers):
            apply_answer(q, answers[i], ch)
        if q["type"] != "fill" and not q.get("options"):
            print(f"  ! {mid} question {i + 1} has no options (open question): skipped")
            continue
        q = {"id": f"{mid[:3]}-q{i + 1:02d}", **q, "skills": skills, "objectives": objectives}
        qs.append(q)
    return {"id": f"{mid[:3]}-quiz", "title": "Check yourself", "pass_score": 70, "questions": qs}


# ── Chapter → module ─────────────────────────────────────────────────────────────
def chapter_title(tex: str) -> str:
    m = re.search(r"\\chapter\{", tex)
    title, _ = group(tex, m.end() - 1)
    return plain(title)


def convert_chapter(entry) -> dict:
    num, rel, mid, part, level, skills = entry
    stem = Path(rel).name
    ch = Chapter(num, mid)
    raw = strip_comments(extract_code(read_chapter(rel), ch))
    title = chapter_title(raw)
    tex = raw[raw.index("\\chapter{"):]
    _, j = group(tex, len("\\chapter"))
    tex = re.sub(r"^\s*\\label\{[^}]+\}", "", tex[j:])
    tex = extract_figures(tex, ch, stem)

    # Objectives from the opening exam box
    ex = env_body(tex, "exambox") or ""
    objectives = []
    for o in re.findall(r"\\objective\{([^}]+)\}", ex):
        for x in o.split(","):
            x = x.strip()
            if x in KNOWN_OBJECTIVES and x not in objectives:
                objectives.append(x)
    intro_objectives = [plain(re.sub(r"\\objective\{[^}]+\}", "", it)).strip() for it in top_items(ex, "itemize")]

    # The "Check yourself" quiz (the quiz box with a questions list) and its answers are taken out of the flow;
    # other quiz/answer boxes (Chapter 0's examples of every exam format) stay in the lessons as callouts.
    quiz_parts: list[str] = []
    ans_parts: list[str] = []
    def take_quiz(m):
        if "\\begin{questions}" in m.group(0):   # Chapter 4 has two "Check yourself" quizzes: both are kept, in order
            quiz_parts.append(m.group(0))
            return ""
        title = re.search(r"title=\{(?:\\fa[A-Za-z]+\\?\s*)?((?:[^{}]|\{[^{}]*\})*)\}", m.group(1) or "")
        return f"\n\nBOXOPENQUIZX{plain(title.group(1)) if title else 'Example'}\n\n{m.group(2)}\n\nBOXCLOSEX\n\n"
    def take_answers(m):
        if "\\begin{answers}" in m.group(0):
            ans_parts.append(m.group(0))
            return ""
        return f"\n\nBOXOPENQUIZXAnswer\n\n{m.group(2)}\n\nBOXCLOSEX\n\n"
    tex = re.sub(r"\\begin\{quizbox\}(\[(?:[^\[\]]|\{[^}]*\})*\])?(.*?)\\end\{quizbox\}", take_quiz, tex, flags=re.S)
    tex = re.sub(r"\\begin\{answerbox\}(\[(?:[^\[\]]|\{[^}]*\})*\])?(.*?)\\end\{answerbox\}", take_answers, tex, flags=re.S)
    summary_tex = env_body(tex, "summarybox")
    tex = re.sub(r"\\begin\{summarybox\}.*?\\end\{summarybox\}", "", tex, flags=re.S)

    overlay = load_overlay(num)
    lab_links = {}
    for lab in overlay.get("labs") or []:
        for st in lab.get("steps", []):
            for b in ([st["labbox"]] if isinstance(st.get("labbox"), int) else st.get("labbox", [])):
                lab_links[b] = (lab["id"], f"step “{st['title']}”" if len(lab["steps"]) > 1 else "")

    # Chapters whose lab boxes are practised in the browser (SQL practice, DuckDB-WASM) instead of a workspace lab
    for b in overlay.get("sql_practice") or []:
        lab_links[b] = ("@sql", str(b))

    tex = mark_boxes(tex, ch)

    lessons = []
    sec_no = 0
    for sec_title, starred, sec_tex in split_sections(tex):
        if sec_title is None:
            if not sec_tex.strip():
                continue
            md = to_markdown(sec_tex, ch, lab_links)
            if md.strip():
                lessons.append({"id": f"{mid[:3]}-s00", "title": "Overview", "kind": "course", "minutes": minutes(md), "body": md})
            continue
        if not starred:
            sec_no += 1
        if re.search(r"check yourself", sec_title, re.I) and len(plain(sec_tex)) < 40:
            continue
        md = to_markdown(sec_tex, ch, lab_links)
        if not md.strip():
            continue
        t = plain(sec_title)
        kind = "demo" if re.search(r"\blab\b", t, re.I) else "course"
        lessons.append({"id": f"{mid[:3]}-s{sec_no:02d}", "title": f"{num}.{sec_no} {t}" if not starred else t,
                        "kind": kind, "minutes": minutes(md), "body": md})
    # Lessons that are not in the book (e.g. the synthesis labs of Chapter 4), placed after a given lesson.
    for extra in overlay.get("extra_lessons") or []:
        at = next((i for i, l in enumerate(lessons) if l["id"] == extra["after"]), len(lessons) - 1)
        lessons.insert(at + 1, {"id": extra["id"], "title": extra["title"], "kind": extra.get("kind", "demo"),
                                "minutes": extra.get("minutes", 30), "body": extra["body"].strip() + "\n"})
    if summary_tex:
        md = to_markdown(summary_tex, ch)
        lessons.append({"id": f"{mid[:3]}-sum", "title": "Chapter summary", "kind": "course", "minutes": 5, "body": md})

    quiz = build_quiz(num, mid, quiz_parts, ans_parts, ch, skills, objectives)
    # Checkpoints: the chapter-quiz questions that test each section (mapping from the Model Citizen project).
    qids = {q["id"] for q in (quiz or {}).get("questions", [])}
    for l in lessons:
        cps = [q for q in CHECKPOINTS.get(l["id"], []) if q in qids]
        if cps:
            l["checkpoints"] = cps
    labs = build_labs(overlay, ch, skills)

    ideas = env_body(raw, "ideabox") or env_body(raw, "whybox") or ""
    summary = plain(ideas).split(". ")[0].strip().rstrip(".") + "." if ideas else title
    total = sum(l["minutes"] for l in lessons) + sum(l.get("minutes", 0) for l in labs) + (15 if quiz else 0)
    mod = {
        "id": mid, "phase": part, "order": num, "title": title, "summary": summary, "level": level,
        "minutes": total, "skills": skills, "objectives": objectives,
        "pdf_chapters": [f"Chapter {num} — {title}"],
        "intro": {"objectives": intro_objectives, "prerequisites": [CHAPTERS[num - 1][2]] if num > 0 else []},
        "lessons": lessons, "quiz": quiz, "labs": labs,
    }
    if overlay.get("capstone"):
        mod["capstone"] = True
    return mod


# ── Labs (overlay files) ─────────────────────────────────────────────────────────
def load_overlay(num: int) -> dict:
    f = LABS / f"c{num:02d}.yaml"
    return yaml.safe_load(f.read_text(encoding="utf-8")) if f.exists() else {}


def labbox_markdown(ch: Chapter, n: int) -> str:
    box = ch.labboxes[n - 1]
    return to_markdown(box["body"], ch).strip()


LEGACY = Path(__file__).resolve().parent / "legacy"


def legacy_lab(lab_id: str) -> dict:
    for f in sorted(LEGACY.glob("m*.yaml")):
        for lab in (yaml.safe_load(f.read_text(encoding="utf-8")).get("labs") or []):
            if lab["id"] == lab_id:
                return lab
    raise KeyError(lab_id)


def build_labs(overlay: dict, ch: Chapter, skills) -> list:
    labs = [legacy_lab(i) for i in overlay.get("legacy", [])]
    for lab in overlay.get("labs") or []:
        lab = dict(lab)
        lab.setdefault("skills", skills)
        steps = []
        for st in lab["steps"]:
            st = dict(st)
            boxes = st.pop("labbox", None)
            parts = []
            if st.get("intro"):
                parts.append(st.pop("intro").strip())
            if boxes:
                for b in ([boxes] if isinstance(boxes, int) else boxes):
                    parts.append(f"**From the book — {ch.labboxes[b - 1]['title']}**\n\n" + labbox_markdown(ch, b))
            if st.get("instructions"):
                parts.append(st["instructions"].strip())
            if st.get("platform"):
                parts.append("> [!NOTE|On this platform]\n" + "\n".join("> " + l for l in st.pop("platform").strip().split("\n")))
            st["instructions"] = "\n\n".join(parts) + "\n"
            steps.append(st)
        lab["steps"] = steps
        labs.append(lab)
    return labs


# ── Mock exams ───────────────────────────────────────────────────────────────────
def convert_mock(qnum: int, anum: int, exam_id: str) -> tuple[dict, list]:
    qrel = f"part9/ch{qnum}-mock{(qnum - 26) // 2}"
    arel = f"part9/ch{anum}-mock{(qnum - 26) // 2}-answers"
    ch = Chapter(qnum, exam_id)
    qtex = strip_comments(extract_code(read_chapter(qrel), ch))
    atex = strip_comments(extract_code(read_chapter(arel), ch))
    title = chapter_title(qtex)
    items = top_items(qtex, "questions")
    keys = list(re.finditer(r"\\mockkey\{(\d+)\}\{([^}]*)\}\{([^}]*)\}", atex))
    questions = []
    for i, item in enumerate(items):
        q = parse_question(item, ch)
        q.pop("label", None)
        k = keys[i]
        end = keys[i + 1].start() if i + 1 < len(keys) else atex.find("\\section", k.end()) if atex.find("\\section", k.end()) > 0 else len(atex)
        expl = atex[k.end():end]
        expl = re.sub(r"\\end\{questions\}|\\endgroup", "", expl)
        obj = k.group(2).strip()
        apply_answer(q, "\\textbf{" + k.group(3) + "}" + expl, ch)
        q = {"id": f"{exam_id}-q{i + 1:02d}", **q, "skills": [OBJECTIVE_SKILLS.get(obj, "dbt-fundamentals")],
             "objectives": [obj] if obj in KNOWN_OBJECTIVES else []}
        questions.append(q)
    n = (qnum - 26) // 2
    exam = {"id": exam_id, "title": f"Mock Exam {n} — 65 questions (book Chapter {qnum})",
            "description": "The book's full practice exam: 65 questions in the real exam formats, 120 minutes, "
                           "with the answer key and an explanation for every option.",
            "num_questions": len(questions), "time_limit_minutes": 120, "pass_score": 65, "seed": n,
            "questions": [q["id"] for q in questions]}
    return exam, questions


# ── YAML output ──────────────────────────────────────────────────────────────────
class Dumper(yaml.SafeDumper):
    def ignore_aliases(self, data):
        return True


def str_repr(dumper, data: str):
    if "\n" in data:
        return dumper.represent_scalar("tag:yaml.org,2002:str", data, style="|")
    return dumper.represent_scalar("tag:yaml.org,2002:str", data)


Dumper.add_representer(str, str_repr)


def dump(obj, path: Path, header: str = ""):
    text = yaml.dump(obj, Dumper=Dumper, sort_keys=False, allow_unicode=True, width=10_000)
    path.write_text(header + text, encoding="utf-8")


def main(argv):
    global LABELS
    LABELS = build_labels()
    wanted = {int(a) for a in argv} if argv else None
    header = "# Generated by scripts/book/convert.py from reference/dbt-bible — edit the book or the lab overlay, then re-run.\n"
    for entry in CHAPTERS:
        if wanted is not None and entry[0] not in wanted:
            continue
        mod = convert_chapter(entry)
        dump(mod, OUT / f"{entry[2]}.yaml", header)
        q = len(mod["quiz"]["questions"]) if mod["quiz"] else 0
        print(f"ch{entry[0]:02d} {entry[2]:<32} lessons={len(mod['lessons']):<3} quiz={q:<3} labs={len(mod['labs'])}")
    if wanted is None or 28 in wanted:
        exams, bank = [], []
        for qn, an, eid in MOCKS:
            exam, qs = convert_mock(qn, an, eid)
            exams.append(exam)
            bank.extend(qs)
            print(f"{eid}: {len(qs)} questions")
        exams.append({"id": "mock-quick", "title": "Quick drill — 15 questions", "num_questions": 15, "time_limit_minutes": 28,
                      "description": "15 questions drawn at random from every quiz and mock exam, weighted like the exam topics.",
                      "pass_score": 65, "seed": 7})
        dump({"exams": exams, "bank": bank}, ROOT / "content/mock-exams.yaml",
             header + "# Mock exams are the book's three practice exams (fixed question lists, in book order).\n")


if __name__ == "__main__":
    main(sys.argv[1:])

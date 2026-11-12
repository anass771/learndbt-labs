#!/usr/bin/env python3
"""Render every TikZ picture of the dbt-bible book to an SVG used by the lessons.

Usage: python3 scripts/book/figures.py [chapter-file ...]
Writes apps/web/public/book/figs/<chapter-stem>-<n>.svg (n = 1-based order in the chapter).
Needs pdflatex (with TikZ) and pdftocairo.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK = ROOT / "reference/dbt-bible"
OUT = ROOT / "apps/web/public/book/figs"

PREAMBLE = r"""\documentclass[border=4pt]{standalone}
\usepackage[T1]{fontenc}
\usepackage{helvet}\renewcommand{\ttdefault}{pcr}
\renewcommand{\familydefault}{\sfdefault}
\usepackage{amsmath,amssymb,xcolor}
\usepackage{tikz}
\usetikzlibrary{arrows.meta,positioning,shapes.geometric,shapes.misc,fit,backgrounds,calc,decorations.pathreplacing,shadows}
\definecolor{accent}{HTML}{E8573F}\definecolor{ink}{HTML}{1F2A44}\definecolor{muted}{HTML}{6B7280}
\definecolor{codebg}{HTML}{F6F7F9}\definecolor{codeframe}{HTML}{D7DBE2}\definecolor{outbg}{HTML}{FBFBF5}
\definecolor{kw}{HTML}{1D4ED8}\definecolor{str}{HTML}{047857}\definecolor{cmt}{HTML}{8A8F98}\definecolor{jinja}{HTML}{B45309}
\definecolor{whyC}{HTML}{2563EB}\definecolor{ideaC}{HTML}{D97706}\definecolor{labC}{HTML}{059669}\definecolor{trapC}{HTML}{DC2626}
\definecolor{tipC}{HTML}{0891B2}\definecolor{examC}{HTML}{1F2A44}\definecolor{quizC}{HTML}{7C3AED}\definecolor{deepC}{HTML}{6B7280}
\newcommand{\code}[1]{\texttt{\color{ink}#1}}
\newcommand{\term}[2]{\textbf{#1}}
\newcommand{\key}[1]{\fbox{\ttfamily\footnotesize #1}}
\newcommand{\objective}[1]{\textbf{EXAM #1}}
\newcommand{\faCheck}{\checkmark}\newcommand{\faTimes}{$\times$}
\providecommand{\faProjectDiagram}{}\providecommand{\faDatabase}{}\providecommand{\faUser}{}\providecommand{\faUsers}{}
\providecommand{\faFile}{}\providecommand{\faCog}{}\providecommand{\faArrowRight}{$\rightarrow$}
\begin{document}
"""


def pictures(tex: str):
    return re.findall(r"\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}", tex, re.S)


def chapter_text(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    # ch04-sql.tex only \input's its two halves
    return re.sub(r"\\input\{([^}]+)\}", lambda m: (BOOK / (m.group(1) + ".tex")).read_text(encoding="utf-8"), text)


def tikzsets(tex: str) -> str:
    """Chapter-level \\tikzset{...} style blocks (balanced braces), needed by its pictures."""
    out, i = [], 0
    while (i := tex.find("\\tikzset{", i)) >= 0:
        depth, j = 0, i + len("\\tikzset")
        for j in range(j, len(tex)):
            depth += {"{": 1, "}": -1}.get(tex[j], 0)
            if depth == 0:
                break
        out.append(tex[i:j + 1])
        i = j + 1
    return "\n".join(out)


def render(stem: str, idx: int, pic: str, work: Path, styles: str = "") -> bool:
    name = f"{stem}-{idx}"
    tex = work / f"{name}.tex"
    tex.write_text(PREAMBLE + styles + "\n" + pic + "\n\\end{document}\n", encoding="utf-8")
    r = subprocess.run(["pdflatex", "-interaction=nonstopmode", "-halt-on-error", tex.name], cwd=work, capture_output=True, text=True)
    if r.returncode != 0:
        err = [l for l in r.stdout.splitlines() if l.startswith("!")][:3]
        print(f"  FAIL {name}: {' | '.join(err)}")
        return False
    subprocess.run(["pdftocairo", "-svg", f"{name}.pdf", str(OUT / f"{name}.svg")], cwd=work, check=True)
    return True


def main(files):
    OUT.mkdir(parents=True, exist_ok=True)
    ok = fail = 0
    with tempfile.TemporaryDirectory() as tmp:
        for f in files:
            path = Path(f)
            text = chapter_text(path)
            styles = tikzsets(text)
            for i, pic in enumerate(pictures(text), 1):
                if render(path.stem, i, pic, Path(tmp), styles):
                    ok += 1
                else:
                    fail += 1
    print(f"{ok} figures rendered, {fail} failed")


if __name__ == "__main__":
    args = sys.argv[1:] or sorted(str(p) for p in BOOK.glob("parts/*/ch*.tex") if not p.stem.endswith(("-a", "-b")))
    main(args)

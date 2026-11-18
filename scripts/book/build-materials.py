#!/usr/bin/env python3
"""
Builds the course materials folder that the dbt book calls `~/dbt-bible`, as a zip a learner downloads from the
platform (apps/web/public/downloads/dbt-bible.zip, served to signed-in learners only).

    python3 scripts/book/build-materials.py

The zip holds what the book's local labs use:
  labs/data, labs/setup.sql, labs/updates             practice data and loading scripts (Chapters 2, 13, 21, 25)
  labs/practice-project/jaffle_dbt                    reference project as a Git repository, one tag per chapter (ch06…ch25)
  labs/practice-project/bugs                          the nine bug patches of Chapter 22
  labs/capstone/…                                     ShopFlow data and scripts, and shopflow_dbt with tags m00…m14 (Chapter 26)
  tools/run_sql.py                                    the small query helper used in Chapters 17 and 20
The two reference repositories are rebuilt from content/reference/<repo>/<tag>.json, the same snapshots the
platform labs start from, so the downloaded tags and the platform always agree.
"""
import json, os, shutil, subprocess, tempfile, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BOOK = os.path.join(ROOT, 'reference', 'dbt-bible')
OUT = os.path.join(ROOT, 'apps', 'web', 'public', 'downloads', 'dbt-bible.zip')
# Fixed identity and dates: the same snapshots always give the same commits and tags.
GIT_ENV = {**os.environ, 'GIT_AUTHOR_NAME': 'LearnDBT Labs', 'GIT_AUTHOR_EMAIL': 'course@learndbtlabs.com',
           'GIT_COMMITTER_NAME': 'LearnDBT Labs', 'GIT_COMMITTER_EMAIL': 'course@learndbtlabs.com',
           'GIT_AUTHOR_DATE': '2026-01-12T09:00:00+00:00', 'GIT_COMMITTER_DATE': '2026-01-12T09:00:00+00:00'}

README = """# dbt-bible: course materials

The book calls this folder `~/dbt-bible`. Unzip it in your home folder:

    cd ~ && unzip ~/Downloads/dbt-bible.zip

| Folder | Used in |
|--------|---------|
| `labs/data`, `labs/setup.sql` | Chapter 2: build the practice database in `~/dbt-course/practice` |
| `labs/updates` | Chapters 13 and 21: new loading days and fresh rows |
| `labs/practice-project/jaffle_dbt` | Chapters 6 to 25: the reference project, one Git tag per chapter (`ch06` … `ch25`) |
| `labs/practice-project/bugs` | Chapter 22: nine bug patches (`git apply`, `git apply -R`) |
| `labs/capstone` | Chapter 26: ShopFlow data, scripts and the solution repository `shopflow_dbt` (tags `m00` … `m14`) |
| `tools/run_sql.py` | Chapters 17 and 20: run one SQL query on a DuckDB file |

Compare with the reference only after your own attempt.
"""


def git(cwd, *args):
    subprocess.run(['git', *args], cwd=cwd, env=GIT_ENV, check=True, stdout=subprocess.DEVNULL)


def build_repo(repo, dest):
    """One commit and one tag per snapshot, in the order of index.json; each snapshot is the full tree."""
    src = os.path.join(ROOT, 'content', 'reference', repo)
    os.makedirs(dest)
    git(dest, 'init', '-q', '-b', 'main')
    for entry in json.load(open(os.path.join(src, 'index.json'), encoding='utf-8')):
        snap = json.load(open(os.path.join(src, entry['tag'] + '.json'), encoding='utf-8'))
        for name in os.listdir(dest):
            if name != '.git':
                p = os.path.join(dest, name)
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
        for rel, content in snap['files'].items():
            p = os.path.join(dest, rel)
            if not os.path.realpath(p).startswith(os.path.realpath(dest) + os.sep): raise SystemExit(f'unsafe path {rel}')
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'w', encoding='utf-8', newline='') as fh: fh.write(content)
        git(dest, 'add', '-A')
        git(dest, 'commit', '-q', '--allow-empty', '-m', entry['message'])
        git(dest, 'tag', entry['tag'])
    return len(json.load(open(os.path.join(src, 'index.json'), encoding='utf-8')))


def main():
    with tempfile.TemporaryDirectory() as tmp:
        top = os.path.join(tmp, 'dbt-bible')
        labs = os.path.join(top, 'labs')
        os.makedirs(labs)
        for rel in ['data', 'updates', 'practice-project/bugs', 'capstone/data', 'capstone/seeds', 'capstone/updates']:
            shutil.copytree(os.path.join(BOOK, 'labs', rel), os.path.join(labs, rel))
        for rel in ['setup.sql', 'capstone/setup.sql', 'capstone/README.md']:
            shutil.copy2(os.path.join(BOOK, 'labs', rel), os.path.join(labs, rel))
        n1 = build_repo('jaffle', os.path.join(labs, 'practice-project', 'jaffle_dbt'))
        n2 = build_repo('shopflow', os.path.join(labs, 'capstone', 'shopflow_dbt'))
        os.makedirs(os.path.join(top, 'tools'))
        shutil.copy2(os.path.join(BOOK, 'tools', 'run_sql.py'), os.path.join(top, 'tools', 'run_sql.py'))
        with open(os.path.join(top, 'README.md'), 'w', encoding='utf-8') as fh: fh.write(README)
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for dirpath, dirnames, filenames in os.walk(top):
                dirnames.sort()
                for f in sorted(filenames):
                    p = os.path.join(dirpath, f)
                    info = zipfile.ZipInfo(os.path.relpath(p, tmp), date_time=(2026, 1, 12, 9, 0, 0))
                    info.external_attr = (0o755 if os.access(p, os.X_OK) else 0o644) << 16
                    info.compress_type = zipfile.ZIP_DEFLATED
                    with open(p, 'rb') as fh: z.writestr(info, fh.read())
    print(f'{os.path.relpath(OUT, ROOT)}: {os.path.getsize(OUT) // 1024} KB (jaffle_dbt: {n1} tags, shopflow_dbt: {n2} tags)')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Import the book's reference projects, one snapshot per Git tag, into content/reference/.

Source: the public Model Citizen repository (same book), folder site/public/reference — every tag of the book's
reference repositories with the full content of every file:
  jaffle_dbt  ch06 … ch25   (the practice project, state at the end of each chapter)
  shopflow_dbt m00 … m14    (the capstone, state at the end of each milestone)
and site/public/presets/dbt/packages.json (dbt_utils 1.4.1 and audit_helper 0.14.0, Apache-2.0), vendored so that
labs never need hub.getdbt.com.

Usage: python3 -I scripts/book/reference.py <path to model-citizen>/site/public
Writes content/reference/{jaffle,shopflow}/<tag>.json and content/reference/packages.json (JSON only, nothing run).
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "content", "reference")
# Package files a dbt project needs (macros, project file); CI, docs and integration tests are left out.
KEEP_PKG = (".sql", "dbt_project.yml", "LICENSE", "README.md")
SKIP_PKG = ("/.github/", "/.circleci/", "/integration_tests/", "/docs/", "/tests/", "/supported_adapters")


def snapshot(path):
    d = json.load(open(path, encoding="utf-8"))
    files = {f["path"]: f["content"] for f in d["files"] if not f.get("binary") and f.get("content") is not None}
    return {"repo": d["repo"], "tag": d["tag"], "prev": d.get("prev"), "message": d.get("tag_message", ""),
            "subject": d.get("subject", ""), "files": dict(sorted(files.items()))}


def main(src):
    total = 0
    for repo in ("jaffle", "shopflow"):
        os.makedirs(os.path.join(OUT, repo), exist_ok=True)
        tags = []
        for p in sorted(glob.glob(os.path.join(src, "reference", repo, "*.json"))):
            name = os.path.basename(p)
            if name.startswith(("diff", "index")):
                continue
            s = snapshot(p)
            with open(os.path.join(OUT, repo, name), "w", encoding="utf-8") as fh:
                json.dump(s, fh, ensure_ascii=False, indent=0)
            tags.append({"tag": s["tag"], "message": s["message"], "files": len(s["files"])})
            total += 1
        with open(os.path.join(OUT, repo, "index.json"), "w", encoding="utf-8") as fh:
            json.dump(tags, fh, ensure_ascii=False, indent=1)
        print(repo, [t["tag"] for t in tags])
    pk = json.load(open(os.path.join(src, "presets", "dbt", "packages.json"), encoding="utf-8"))
    files = {p: c for p, c in pk["files"].items()
             if p.endswith(KEEP_PKG) and not any(x in "/" + p for x in SKIP_PKG)}
    with open(os.path.join(OUT, "packages.json"), "w", encoding="utf-8") as fh:
        json.dump({"packages": pk["packages"], "files": dict(sorted(files.items()))}, fh, ensure_ascii=False)
    print(f"{total} snapshots, packages: {[p['name'] + ' ' + p['version'] for p in pk['packages']]}, {len(files)} package files")


if __name__ == "__main__":
    main(sys.argv[1])

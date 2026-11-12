#!/usr/bin/env python3
"""Sanity checks on the converted questions: every answer must be consistent with its format."""
import glob
import sys
import yaml

def problems(q):
    t, n, a = q["type"], len(q.get("options", [])), q.get("answer", [])
    if t == "fill":
        b = q.get("extra", {}).get("blanks")
        return [] if b and all(b) else ["no accepted answer"]
    if n < 2:
        return [f"{n} option(s)"]
    if t in ("single", "hotspot"):
        return [] if len(a) == 1 and 0 <= a[0] < n else [f"answer {a}"]
    if t == "multiple":
        return [] if len(a) >= 2 and all(0 <= x < n for x in a) else [f"answer {a}"]
    if t == "domc":
        return [] if len(a) == n and set(a) <= {0, 1} else [f"answer {a}"]
    if t == "ordering":
        return [] if sorted(a) == list(range(n)) else [f"answer {a} not a permutation of {n}"]
    if t == "matching":
        r = len(q.get("extra", {}).get("right", []))
        return [] if len(a) == n and all(0 <= x < r for x in a) and r >= 2 else [f"answer {a}, {r} right items"]
    return [f"unknown type {t}"]

bad = total = 0
files = sorted(glob.glob("content/modules/c*.yaml"))
for f in files:
    m = yaml.safe_load(open(f))
    for q in (m.get("quiz") or {}).get("questions", []):
        total += 1
        for p in problems(q):
            bad += 1; print(f"{q['id']:<10} {q['type']:<9} {p} | {q['prompt'][:70]!r}")
mock = yaml.safe_load(open("content/mock-exams.yaml"))
for q in mock["bank"]:
    total += 1
    for p in problems(q):
        bad += 1; print(f"{q['id']:<10} {q['type']:<9} {p} | {q['prompt'][:70]!r}")
print(f"{total} questions, {bad} problem(s)")
sys.exit(1 if bad else 0)

# Brief, second pass: fix what the first pass left in the English diagrams

Read `BRIEF.md` first (same folder, same rules, same translation terminology). The first pass is done: every figure has
`work/<name>.en.json` and `out/<name>.png`. Your job is to fix the problems listed for your figures in `ISSUES.md`
(search your figure names there), by **adding** to the existing `.en.json`. Do not remove or change the existing
`lines` / `merge` / `size` / `fr` / `add` entries unless one is clearly wrong.

Folder: `/tmp/claude-0/-home-user-learndbtlabs/fd7bd946-f0a4-5207-8a83-acfc1a1b493c/scratchpad/figs-en`
(always `cd` there, run with `OMP_THREAD_LIMIT=1`).

## New tool options (in `<name>.en.json`)

```json
"patch": [
  {"box": [478, 46, 570, 64], "text": "Subquery"},
  {"box": [20, 80, 40, 260], "text": "measure", "rotate": 90},
  {"box": [60, 300, 400, 318], "text": "Principle of…", "font": "sans", "size": 13, "align": "left"}
],
"erase": [[431, 120, 436, 124]]
```

- `patch`: the box is painted with the colour around it (or `"bg": "#rrggbb"`), then `text` is drawn centred in it, in
  the colour that stood out in the box (or `"color": "#ffffff"`). Optional: `size` (font px; default from the box
  height), `rotate` (90 = text reads bottom-to-top, -90 = top-to-bottom), `align: "left"`, `dx`/`dy` (pixel nudges),
  `font: "sans"` (for text that was in the web page's sans-serif font, in page captures). An empty `text` only erases.
  Use it for: titles in light text on dark fills, rotated labels, lines the detector missed, lines whose box was cut.
- `erase`: plain boxes painted with the colour around them (stray i-dots, descender tails, slivers of old letters).
- Patches are applied last, on top of everything else.
- `python3 figtool.py light <name>` lists candidate boxes of **light text on dark fills** (ids L0, L1…, coordinates
  printed) and writes `work/<name>.light.png` (2x, boxes drawn). Many candidates are noise; use the one on your title.

## Finding coordinates

Boxes are in original pixels (the figure is 1049 px wide). Crop and zoom the original to measure, e.g.
```python
from PIL import Image
im = Image.open('/home/user/learndbtlabs/apps/web/public/bootcamp/figs/adv-018.png')
im.crop((0, 100, 300, 300)).resize((900, 600)).save('work/_zoom-adv-018.png')   # then Read it
```
Make a patch box cover the French text fully (a few px margin) but **never** a border, arrow or other shape: if text
touches an arrow, use a tight box, or several small boxes, or `erase` boxes plus one `patch` with only text placed
where it is free. Check the result closely.

## Special cases

- **Arrow through the text** (e.g. "les lignes" with an arrow across): erase only the letters on each side of the arrow
  with tight `erase` boxes, then draw the English with `patch` (empty text not needed) in free space next to it, or
  keep the French if no clean result is possible (say so in the report).
- **Page captures** (deb-029, int-083, int-113): they contain lesson page text (heading, paragraph, caption, callout)
  in the web sans-serif font. Replace that text with English using `patch` with `"font": "sans"`, matching size,
  colour and left alignment, line by line. Keep the hand-drawn part as done in pass 1.
- **Left-aligned labels that were centred** (listed as "left-aligned"): optional. Fix only if clearly misaligned:
  replace the line by `""` in `lines` and redraw it with a `patch` with `"align": "left"` at the original left edge.

## After each figure

Render (`python3 figtool.py render <name>`), Read `work/<name>.compare.png` (zoom on the changed areas) and check:
no French left, no shape damaged, text size consistent with neighbours. Iterate until right.

## Rules

Only edit the `.en.json` of your own figures. Never edit `figtool.py`, never touch the repository, never run git.
Report at the end: per figure, what you fixed and anything still in French (with why).

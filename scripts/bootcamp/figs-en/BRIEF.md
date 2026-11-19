# Brief: English versions of the SQL Bootcamp diagrams

The SQL Bootcamp lessons (written in French, now translated into English) contain hand-drawn diagrams (Excalidraw style,
PNG, 1049 px wide) in `/home/user/learndbtlabs/apps/web/public/bootcamp/figs/<name>.png`. Their labels are in French.
For the English course we make a copy of each figure where **only the French text lines are replaced** by English,
in the same hand-drawn font (Virgil), at the same place, size and colour. Boxes, arrows and colours stay untouched.

Tool folder (work here): `/tmp/claude-0/-home-user-learndbtlabs/fd7bd946-f0a4-5207-8a83-acfc1a1b493c/scratchpad/figs-en`
Always `cd` there and run commands with `OMP_THREAD_LIMIT=1`.

## For each figure of your lot

1. Look at `work/<name>.boxes.png` (the figure at 2× with every detected text line in a numbered magenta box) and read
   `work/<name>.boxes.json` (`id`, `box` = [x0, y0, x1, y1] in original pixels, `ocr` = rough OCR of the line).
   Look at the original too (`/home/user/learndbtlabs/apps/web/public/bootcamp/figs/<name>.png`) if a box is unclear.
2. Write `work/<name>.en.json`:
   ```json
   {"lines": {"3": "Server: a powerful machine, available 24/7", "5": "People"},
    "merge": [[7, 8]],
    "size": {"3": 0.95}}
   ```
   - `lines`: box id → English text, **only for boxes that contain French words**. Every box you do not list keeps its
     original pixels. So never list: SQL code, keywords (SELECT, JOIN, GROUP BY…), table/column names, values, numbers,
     product names (SQL Server, Power BI…), words already in English, and the noise boxes (bits of dashed borders,
     arrow heads, lines: `—`, `mm`, `ee`…).
   - `merge`: when one French line was detected as several boxes side by side (e.g. "Serveur :" and "machine puissante"),
     merge them so the whole line is replaced by one English text. The first id of the group is the one you translate.
   - `size`: optional factor when a rendered line is visibly too big/small compared with its neighbours (0.85–1.15).
   - A label on several lines: translate each line separately so the meaning stays split the same way
     (e.g. "conteneur : stocke" / "les données" → "container: stores" / "the data").
   - If the figure has **no French text at all**: `{"skip": true}`.
   - Do NOT write `"fr"` or `"add"` unless really needed (see Problems below).
3. Render: `OMP_THREAD_LIMIT=1 python3 figtool.py render <name>` → `out/<name>.png` and `work/<name>.compare.png`
   (original on top, English below).
4. **Look at `work/<name>.compare.png`** and check: no French left; nothing erased that should stay (box edges, arrows,
   code); English text readable, not tiny (the tool shrinks text that does not fit: if it became much smaller than its
   neighbours, use shorter wording); lines aligned like the original. Fix the JSON and render again until it is right.
   Zoom if needed: crop the compare image with a small Python/PIL snippet and Read the crop.

## Translation rules (same as the course text)

- Natural, concise English; "you" for the learner. Keep the meaning, not word-for-word.
- Never translate: SQL keywords, functions and data types; table and column names, including French aliases used in the
  lessons' SQL (`total_ventes`, `nb_commandes`, `Ventes`…) and French string values that are query data; file names,
  paths, code. If a line mixes French prose and code, translate the prose and copy the code exactly.
- Terminology: SGBD → DBMS, base de données → database, requête → query, jointure → join, clé primaire → primary key,
  clé étrangère → foreign key, sous-requête → subquery, fonction de fenêtrage → window function, ligne → row,
  colonne → column, résultat → result, étape → step, vue → view, index → index, déclencheur → trigger,
  procédure stockée → stored procedure, table temporaire → temporary table, entrepôt de données → data warehouse.
- Chart titles/axes are prose: translate them ("Ventes par mois" → "Sales by month"; month names → January…).
- Decimal commas in prose numbers → points (0,2 → 0.2); keep numbers inside code/results as they are.

## Problems

- A French line that was **not detected** (no box): write it in your report (figure + text). Do not try to fix it.
- A box that **swallowed part of a shape** (erasing it would cut a border or arrow): do not list it; report it.
- Text that cannot fit even with short wording: report it.

## Rules

- Only write files in `work/` (your figures' `.en.json`) and let the tool write `out/`. Never edit `figtool.py`,
  never touch the repository, never run git.
- Work through your whole list, one figure at a time. At the end, report: figures done, figures skipped (no French),
  and every problem (figure, box, what is wrong).

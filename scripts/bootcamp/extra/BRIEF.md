# Brief: quizzes and SQL labs for the SQL Bootcamp modules

The SQL Bootcamp (content/modules/sb01…sb34 and sbp1…sbp4, written in **French**, "tu") has lessons but no graded quiz
and too few practice exercises. For each module of your list you write **one file**
`scripts/bootcamp/extra/<module>.yaml` (e.g. `sb04.yaml`, `sbp1.yaml`) with a quiz and labs, in **French and English**.
Work from the repository root `/home/user/learndbtlabs`. **Never run git. Write no other file.**

## 1. Read the module first

`content/modules/<module>-*.yaml`: every lesson (`lessons[].body`), so the questions and exercises test what the
lessons teach (same vocabulary, same examples, same tables). Look also at the exercises that already exist for the
module in `content/practice/sql-bootcamp.yaml` (ids starting with the module, e.g. `sb04-s05-e1`): do not repeat them.
For the English wording, follow the existing English of the module in `content/i18n/en/<module>.yaml`
(terminology: SGBD → DBMS, requête → query, jointure → join, sous-requête → subquery, fonction de fenêtrage → window
function, ligne → row, colonne → column, vue → view, déclencheur → trigger, procédure stockée → stored procedure,
table temporaire → temporary table, entrepôt de données → data warehouse; "you"). Never translate SQL keywords,
functions, table or column names, or code.

## 2. File format

```yaml
module: sb04
quiz:
  questions:
    - id: sb04-q01                      # sb04-q01 … sb04-q12
      type: single                       # single | multiple | ordering | matching | fill
      prompt: {fr: "Que renvoie cette requête ?\n\n```sql\nSELECT …\n```", en: "What does this query return?\n\n```sql\nSELECT …\n```"}
      options: {fr: ["…", "…", "…", "…"], en: ["…", "…", "…", "…"]}
      answer: [2]                        # index (from 0) of the right option
      explanation: {fr: "…", en: "…"}    # why the right answer is right AND why the tempting wrong one is wrong
    - id: sb04-q02
      type: multiple                     # 2+ right options
      answer: [0, 3]
    - id: sb04-q03
      type: ordering                     # options shown shuffled; answer = the correct order as indexes of options
      answer: [2, 0, 3, 1]
    - id: sb04-q04
      type: matching                     # each option matched to one of `right`; answer[i] = index in right for option i
      options: {fr: ["`WHERE`", "`HAVING`"], en: ["`WHERE`", "`HAVING`"]}
      right: {fr: ["avant l'agrégation", "après l'agrégation"], en: ["before aggregation", "after aggregation"]}
      answer: [0, 1]
    - id: sb04-q05
      type: fill                         # one \_\_\_ per blank in prompt (fr AND en); blanks = accepted answers
      prompt: {fr: "Pour trier du plus grand au plus petit, on écrit ORDER BY score \\_\\_\\_.", en: "To sort from largest to smallest, you write ORDER BY score \\_\\_\\_."}
      blanks: [["DESC", "desc"]]
      explanation: {fr: "…", en: "…"}
labs:
  groups:                                # one group per lesson that gets exercises
    - id: sb04-s05-lab                   # <lesson id>-lab
      lesson: sb04-s05                   # the lesson the lab is shown at the end of
      title: {fr: "ORDER BY : trier le résultat", en: "ORDER BY: sorting the result"}
      concept: {fr: "Une ou deux phrases qui rappellent la notion.", en: "…"}
      syntax: "SELECT …\nFROM …\nORDER BY colonne DESC"   # optional, code only
  exercises:
    - id: sb04-s05-x1                    # <lesson id>-x1, -x2…
      group: sb04-s05-lab
      title: {fr: "Les meilleurs scores d'abord", en: "Best scores first"}
      prompt: {fr: "Affiche le prénom et le score des clients, du score le plus élevé au plus bas.", en: "…"}
      hint: {fr: "Tables : `customers`.", en: "Tables: `customers`."}
      solution: "SELECT first_name, score\nFROM customers\nORDER BY score DESC"
      ordered: true                      # true when the order of the rows is part of the answer (an ORDER BY is asked)
      names: false                       # true when the column names matter (the prompt asks for an alias)
    - id: sb05-s02-x1                    # exercises that change the database (CREATE, INSERT, UPDATE, DELETE…):
      solution: "CREATE TABLE persons (id INT, person_name VARCHAR(50));\nINSERT INTO persons VALUES (1, 'Ana');"
      check: "SELECT id, person_name FROM persons ORDER BY id"   # the query whose result is compared
```

## 3. What to write per module

- **Quiz: 10 questions** (8 for very short modules, 12 for long ones), mixed types: mostly `single`, plus at least
  one `multiple` and one `fill` or `ordering`, and `matching` when it fits. Questions about understanding and reading
  SQL (what does this query return, which clause, which result, what is wrong), not trivia. Plausible wrong options.
  Every question has an explanation. Same difficulty as the lessons; French with "tu".
- **Labs: 4 to 8 new exercises** per module, spread over its lessons, from easy to harder; together with the
  existing ones, every important notion should be practised. The learner writes a query; the platform compares its
  result with the solution's. Make prompts precise (which columns, which order, which rows) so that only one result
  is right. Hint = the tables to use, in the same style as the existing ones (`Tables : \`Sales.Orders\`.`).
- Modules with nothing to practise in SQL (sb01 presentation, sb34 AI and prompts): quiz only, `labs: {groups: [], exercises: []}`.
- sb03 (environment): 2 or 3 simple exercises that explore the practice tables.
- Projects sbp1–sbp4: exercises in the spirit of the project steps (profiling, cleaning checks, aggregations,
  analysis), on the practice tables.

## 4. The practice database (DuckDB in the browser, NOT SQL Server)

Tables: `customers`, `orders` (MyDatabase of the beginner chapters) and `Sales.Customers`, `Sales.Employees`,
`Sales.Orders`, `Sales.OrdersArchive`, `Sales.Products` (SalesDB). See `content/templates/practice/bootcamp.sql`.
Solutions must run on **DuckDB**: no `TOP` (use `LIMIT`), no `GETDATE()`/random (results must be fixed), prefer
standard functions (`LENGTH`, `COALESCE`, `CAST`, `CONCAT`, `UPPER`, `TRIM`, `REPLACE`, `SUBSTRING`, `ROUND`,
`ABS`, `EXTRACT`/`DATE_PART`, `DATE_TRUNC`, window functions, CTEs, views, `CREATE TABLE … AS SELECT`, temporary
tables, `CREATE INDEX` all work). DuckDB has no stored procedures, triggers or table partitions: for those modules,
practise what runs (e.g. the queries a procedure would contain, views, CTAS) and test the rest in the quiz. When a
lesson's SQL Server syntax differs, the prompt asks for the result, and the hint may mention the DuckDB function.

## 5. Check your file (must end with "No problem.")

```
npx tsx scripts/bootcamp/extra/check.ts scripts/bootcamp/extra/<module>.yaml
```

It checks the structure and both languages, runs every solution on a fresh practice database and prints the first
rows. Read the rows: they must be what the prompt asks for. Fix and re-run until "No problem."

At the end, report per module: number of questions and exercises, and anything you could not do.

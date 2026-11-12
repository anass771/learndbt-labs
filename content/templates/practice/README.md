# Practice folder (dbt-bible, Part I)

This folder is the platform's version of the book's `~/dbt-course/practice` folder.

- `data/` — the practice data: the shop (`jaffle_shop`: customers, orders, order_items, products) and the
  payment provider (`stripe`: payments). Amounts are in **cents**.
- `setup.sql` — builds the practice database: `duckdb practice.duckdb < setup.sql`

Your workspace already has the tools of the book (Chapter 2): **dbt Core 1.11**, the **DuckDB 1.5 CLI** and
Python. There is no Homebrew and no `~/dbt-course` here: when the book says `~/dbt-course/practice`, use
this folder.

Useful commands:

```bash
duckdb practice.duckdb                         # interactive SQL (quit with .quit)
duckdb practice.duckdb < queries/file.sql      # run a SQL file
sql --db practice.duckdb "select 42"           # quick query with a readable table
```

Quit DuckDB (`.quit`) before you click **Validate**: an open DuckDB session locks the database file.

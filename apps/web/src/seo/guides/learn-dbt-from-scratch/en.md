dbt is not hard to learn, but it sits on top of a few other skills. If you start dbt without them, every error message looks mysterious. Here is what to learn first, in which order, and how to start your first project.

## What you need before dbt

The dbt Analytics Engineering study guide lists the same prerequisites, often called *Checkpoint 0*:

- **SQL** — the most important one. A dbt model *is* a `select` statement. You need joins, aggregations (`group by`), CTEs (`with … as`) and window functions.
- **Git** — branches, commits and pull requests. dbt projects live in a Git repository and changes go through code review.
- **The command line** — moving between folders, reading outputs and exit codes, because you run `dbt build`, `dbt test` or `dbt run` in a terminal.
- **YAML** — the configuration format of dbt (`dbt_project.yml`, sources, tests, documentation). Indentation matters.
- **Jinja** — the templating language that makes SQL dynamic: `{{ ref('stg_orders') }}`, `{% if %}`, macros.
- **A little Python** — only to read Python models; you do not need to be a developer.

## In which order

1. **SQL first.** If you can write a query that joins three tables, groups the result and uses a CTE, you are ready for dbt. If not, spend a few weeks on SQL before anything else.
2. **Command line and Git** in parallel, a little every day.
3. **Your first dbt project:** install dbt, create a project, write a model on top of a source, run it, look at the DAG.
4. **Tests and documentation** right away: a model without tests is not finished.
5. Then the rest: materializations, incremental models, snapshots, macros and packages, and finally deployment, CI and state.

## Learn by building

Reading documentation is not enough: you learn dbt by building a project, breaking it and fixing it. Work on one realistic project (raw orders, customers and payments, for example) that grows chapter after chapter: staging models, then marts, then tests, documentation and a CI pipeline.

## Starting without installing anything

On LearnDBT Labs, each learner gets **VS Code with dbt Core and DuckDB in the browser**, already set up: you write your first model in minutes. If SQL is new to you, the **SQL Bootcamp** takes you from the first `SELECT` to window functions and CTEs, with exercises checked in the browser. Then the dbt chapters follow the prerequisites order above, with labs that check your work automatically.

See the [complete curriculum](/paths), or read [what dbt is](/guides/what-is-dbt) if you are discovering it.

The **Analytics Engineer** sits between the data engineer and the data analyst. Their job is to turn raw data into clean, tested and documented datasets that the whole company can use, with the habits of a software engineer. The role grew with dbt, and dbt is now its main tool.

## What an Analytics Engineer does

- **Models the data**: designs staging models that clean each source, then marts (facts and dimensions) that answer business questions.
- **Writes transformations in SQL** with dbt, in a Git repository, and gets them reviewed through pull requests.
- **Tests the data**: uniqueness, missing values, relationships between tables, accepted values, unit tests on tricky logic.
- **Documents** every model and column, so that analysts know what each field means and where it comes from.
- **Keeps pipelines healthy**: fixes failing builds, checks source freshness, sets up environments and CI so that a change cannot break production.
- **Talks with the business** to agree on definitions: what exactly is an "active customer" or "revenue"?

## How the role differs from its neighbours

| Role | Main focus |
|---|---|
| Data engineer | Moving data: ingestion, infrastructure, pipelines from the applications to the warehouse |
| Analytics Engineer | Transforming and modelling data inside the warehouse into trusted datasets |
| Data analyst | Answering business questions with those datasets: analyses, dashboards, recommendations |

## The skills to learn

1. **SQL**, at a solid level: joins, aggregations, CTEs, window functions.
2. **dbt**: models, sources, tests, documentation, materializations, macros, snapshots, incremental models, state and CI.
3. **Git** and code review, and the **command line**.
4. **Data modelling**: facts and dimensions, grain, naming conventions.
5. **YAML and Jinja**, and enough Python to read Python models.
6. Communication: writing definitions everyone agrees on.

## How to get trained

Start with SQL, then learn dbt by building a real project, and validate your skills with the **dbt Analytics Engineering certification**, the reference credential for the role. On LearnDBT Labs you follow this path in your browser: the SQL Bootcamp, the dbt chapters with labs checked automatically, a capstone project and three mock exams. See the [learning paths](/paths) and the [certification guide](/guides/dbt-analytics-engineering-certification).

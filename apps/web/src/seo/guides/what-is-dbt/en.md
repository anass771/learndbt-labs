**dbt** (data build tool) is an open-source tool that transforms data **inside the data warehouse** with SQL. Companies copy the raw data of their applications into a warehouse (Snowflake, BigQuery, Databricks, Redshift, Postgres, DuckDB…); dbt turns it into clean, tested and documented tables that analysts and dashboards can trust. It is the "T" of **ELT**: extract, load, then transform.

## The idea in three sentences

You write each transformation as a `select` statement in a file. dbt works out the order in which to build them and creates the tables or views in the warehouse. Along the way it tests the data and generates the documentation.

## The main building blocks

- **Models** — a model is a `.sql` file containing one `select`. Running dbt builds it in the warehouse as a view or a table.
- **Sources** — the raw tables loaded into the warehouse, declared in YAML so that dbt knows where the data comes from and can check that it is fresh.
- **`ref()` and the DAG** — instead of writing a table name, a model selects from another model with `{{ ref('stg_orders') }}`. From these references dbt draws the **DAG**, the graph of dependencies, and builds everything in the right order.
- **Materializations** — how a model is stored: `view`, `table`, `incremental` (only new rows are added on later runs) or `ephemeral` (inserted into the models that use it).
- **Tests** — data tests (`unique`, `not_null`, `accepted_values`, `relationships`, or your own) check the data at every run; unit tests check the logic of a model on small examples.
- **Documentation** — descriptions written next to the code become a browsable website with the lineage of every table.
- **Jinja and macros** — make SQL reusable: loops, conditions and functions you write once.
- **Snapshots** — keep the history of rows that change over time.

## dbt Core and the dbt platform

**dbt Core** is the free, open-source engine you run from the command line (`dbt build`, `dbt test`). The **dbt platform** (dbt Cloud) from dbt Labs adds a browser IDE, scheduling, CI and hosted documentation. The certification covers the concepts common to both.

## Why teams use it

dbt brings software engineering habits to data: version control with Git, code review, automated tests, environments for development and production, and CI. The result is data that people can rely on, and a job title built around these skills: the [Analytics Engineer](/guides/analytics-engineer).

To learn it hands-on, see [how to learn dbt from scratch](/guides/learn-dbt-from-scratch) or the [complete curriculum](/paths).

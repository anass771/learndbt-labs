# Northwind Coffee — dbt lab project

Fictional coffee-shop chain used across the LearnDBT Labs.

Raw tables (schema `raw`, loaded by `python3 scripts/load_raw.py`):

| table        | grain                       |
|--------------|-----------------------------|
| customers    | one row per customer        |
| orders       | one row per order           |
| order_items  | one row per order line      |
| payments     | one row per payment         |
| products     | one row per product         |
| stores       | one row per store           |

Useful commands:

```bash
dbt debug       # check the connection
dbt build       # run + test everything
dbt docs generate
```

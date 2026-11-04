"""Load the raw Northwind Coffee CSV files into the `raw` schema of a DuckDB database.

Usage: python3 scripts/load_raw.py [northwind_dev.duckdb]
"""
import sys
from pathlib import Path

import duckdb

db = sys.argv[1] if len(sys.argv) > 1 else "northwind_dev.duckdb"
root = Path(__file__).resolve().parent.parent
con = duckdb.connect(str(root / db))
con.execute("create schema if not exists raw")
for csv in sorted((root / "data/raw").glob("*.csv")):
    table = csv.stem.removeprefix("raw_")
    con.execute(f"create or replace table raw.{table} as select * from read_csv_auto('{csv.as_posix()}', header=true)")
    count = con.execute(f"select count(*) from raw.{table}").fetchone()[0]
    print(f"loaded raw.{table:<12} {count:>5} rows")
con.close()

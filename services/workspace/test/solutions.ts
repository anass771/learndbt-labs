/**
 * Reference solutions used by the end-to-end lab test: for each lab step, the
 * files to write and the commands to run. Running them must make every check
 * of the step pass — this guarantees every lab is actually solvable.
 */
export interface StepSolution { files?: Record<string, string>; run?: string[] }
export type Solutions = Record<string, Record<string, StepSolution>>;

const SOURCES_ALL = `version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: customers
      - name: orders
      - name: order_items
      - name: payments
      - name: products
      - name: stores
`;

export const solutions: Solutions = {
  'lab-unix-basics': {
    s1: { run: ['mkdir -p models/staging models/marts'] },
    s2: { run: ['mv stg_*.sql models/staging/ && mv fct_orders.sql models/marts/'] },
    s3: { run: ['ls models/staging > inventory.txt'] },
  },
  'lab-git-basics': {
    s1: { run: ['git init && git add . && git commit -m "Initial commit"'] },
    s2: { run: ["git switch -c feature/readme && echo 'Owner: Anass' >> README.md && git commit -am 'Add owner'"] },
    s3: { run: ['git switch main && git merge feature/readme'] },
  },
  'lab-sql-analysis': {
    s1: { files: { 'analysis/orders_per_store.sql': `select s.name as store_name, count(*) as completed_orders
from raw.orders o join raw.stores s on s.id = o.store_id
where o.status = 'completed' group by 1\n` } },
    s2: { files: { 'analysis/customer_revenue.sql': `with order_payments as (
  select order_id, sum(amount_cents) as amount_cents from raw.payments group by 1
)
select o.customer_id, sum(op.amount_cents) / 100.0 as revenue
from raw.orders o join order_payments op on op.order_id = o.id
group by 1 order by revenue desc\n` } },
    s3: { files: { 'analysis/first_orders.sql': `with ranked as (
  select customer_id, order_date,
    row_number() over (partition by customer_id order by order_date) as rn
  from raw.orders
)
select customer_id, order_date as first_order_date from ranked where rn = 1\n` } },
  },
  'lab-jinja-pivot': {
    s1: { files: {
      'models/sources.yml': 'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n      - name: payments\n',
      'models/payment_pivot.sql': `{% set methods = ['credit_card', 'gift_card', 'apple_pay', 'cash'] %}
select order_id,
{% for m in methods %}
  sum(case when payment_method = '{{ m }}' then amount_cents end) as {{ m }}_amount{% if not loop.last %},{% endif %}
{% endfor %}
from {{ source('raw', 'payments') }}
group by 1\n`,
    } },
    s2: { run: ['dbt run -s payment_pivot'] },
  },
  'lab-first-model': {
    s1: {},
    s2: { files: { 'models/my_first_model.sql': 'select id, name from raw.stores\n' }, run: ['dbt run'] },
  },
  'lab-staging-models': {
    s1: { files: { 'models/staging/_sources.yml': 'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n      - name: orders\n      - name: customers\n      - name: payments\n' } },
    s2: { files: {
      'models/staging/stg_orders.sql': "select id as order_id, customer_id, store_id, order_date, status from {{ source('raw', 'orders') }}\n",
      'models/staging/stg_customers.sql': "select id as customer_id, first_name, last_name, email, country from {{ source('raw', 'customers') }}\n",
      'models/staging/stg_payments.sql': "select id as payment_id, order_id, payment_method, amount_cents / 100.0 as amount, created_at from {{ source('raw', 'payments') }}\n",
    } },
    s3: { files: { 'models/marts/fct_orders.sql': `with orders as (select * from {{ ref('stg_orders') }}),
payments as (select order_id, sum(amount) as amount from {{ ref('stg_payments') }} group by 1)
select o.order_id, o.customer_id, o.order_date, o.status, coalesce(p.amount, 0) as amount
from orders o left join payments p using (order_id)\n` }, run: ['dbt run -s +fct_orders'] },
  },
  'lab-materializations': {
    s1: { files: { 'dbt_project.yml': `name: northwind
version: "1.0.0"
config-version: 2
profile: northwind
model-paths: ["models"]
seed-paths: ["seeds"]
snapshot-paths: ["snapshots"]
macro-paths: ["macros"]
test-paths: ["tests"]
analysis-paths: ["analyses"]
models:
  northwind:
    +materialized: view
    staging:
      +materialized: view
    marts:
      +materialized: table
` } },
    s2: { files: { 'models/intermediate/int_order_payments.sql': "{{ config(materialized='ephemeral') }}\nselect order_id, sum(amount) as amount from {{ ref('stg_payments') }} group by 1\n" }, run: ['dbt run'] },
  },
  'lab-refactor-legacy': {
    s1: { files: {
      'models/staging/stg_customers.sql': "select id as customer_id, lower(email) as email, first_name, country from {{ source('raw', 'customers') }}\n",
      'models/staging/stg_orders.sql': "select id as order_id, customer_id, order_date, status from {{ source('raw', 'orders') }}\n",
    } },
    s2: { files: { 'models/marts/customer_orders.sql': `with c as (select * from {{ ref('stg_customers') }}), o as (select * from {{ ref('stg_orders') }})
select c.customer_id, c.email, count(o.order_id) as orders, min(o.order_date) as first_order_date,
  sum(case when o.status = 'completed' then 1 else 0 end) as completed_orders
from c left join o on o.customer_id = c.customer_id group by 1, 2\n` }, run: ['dbt run'] },
    s3: {},
  },
  'lab-vars-envs': {
    s1: { run: ["printf \"\\nvars:\\n  start_date: '2023-06-01'\\n\" >> dbt_project.yml"], files: { 'models/recent_orders.sql': "select * from {{ source('raw', 'orders') }} where order_date >= '{{ var(\"start_date\") }}'\n" } },
    s2: { run: [`dbt run -s recent_orders --vars '{"start_date": "2024-01-01"}'`] },
    s3: { run: ['dbt run -s recent_orders --target prod'] },
  },
  'lab-macros': {
    s1: { files: { 'macros/cents_to_euros.sql': '{% macro cents_to_euros(column_name, precision=2) %}\n  round({{ column_name }} / 100.0, {{ precision }})\n{% endmacro %}\n' } },
    s2: { files: {
      'models/staging/stg_payments.sql': "select id as payment_id, order_id, {{ cents_to_euros('amount_cents') }} as amount from {{ source('raw', 'payments') }}\n",
      'models/staging/stg_products.sql': "select id as product_id, name, category, {{ cents_to_euros('price_cents') }} as price from {{ source('raw', 'products') }}\n",
    }, run: ['dbt run -s stg_payments stg_products'] },
  },
  'lab-seeds-snapshots': {
    s1: { files: { 'seeds/country_codes.csv': 'country_code,country_name\nFR,France\nBE,Belgium\nCH,Switzerland\nMA,Morocco\nCA,Canada\n' }, run: ['dbt seed'] },
    s2: { files: { 'snapshots/orders_snapshot.yml': "snapshots:\n  - name: orders_snapshot\n    relation: source('raw', 'orders')\n    config:\n      schema: snapshots\n      unique_key: id\n      strategy: check\n      check_cols: [status]\n" }, run: ['dbt snapshot'] },
    s3: { run: [`sql "update raw.orders set status = 'completed' where id = (select min(id) from raw.orders where status <> 'completed')"`, 'dbt snapshot'] },
  },
  'lab-incremental': {
    s1: { files: { 'models/fct_payments.sql': `{{ config(materialized='incremental', unique_key='payment_id') }}
select id as payment_id, order_id, payment_method, amount_cents, created_at
from {{ source('raw', 'payments') }}
{% if is_incremental() %}
where created_at >= (select max(created_at) from {{ this }})
{% endif %}\n` }, run: ['dbt run -s fct_payments'] },
    s2: { run: [`sql "insert into raw.payments values (9999, 1, 'cash', 500, date '2030-01-01')"`, 'dbt run -s fct_payments'] },
  },
  'lab-python-model': {
    s1: { files: { 'models/customer_segments.py': `def model(dbt, session):
    dbt.config(materialized="table")
    df = dbt.ref("fct_orders").df()
    agg = df.groupby("customer_id")["amount"].sum().reset_index()
    agg["segment"] = agg["amount"].apply(lambda a: "vip" if a > 50 else "regular")
    return agg
` }, run: ['dbt run'] },
  },
  'lab-node-selection': {
    s1: { run: ["sed -i \"1i {{ config(tags=['finance']) }}\" models/marts/fct_orders.sql models/staging/stg_payments.sql"] },
    s2: { run: ['dbt run -s +fct_orders'] },
  },
  'lab-testing': {
    s1: { files: { 'models/staging/_models.yml': `version: 2
models:
  - name: stg_orders
    columns:
      - name: order_id
        data_tests: [unique, not_null]
      - name: status
        data_tests:
          - accepted_values:
              arguments: { values: [completed, returned, pending, cancelled] }
      - name: customer_id
        data_tests:
          - relationships:
              arguments: { to: ref('stg_customers'), field: customer_id }
` } },
    s2: { files: { 'tests/assert_positive_payments.sql': "select * from {{ ref('stg_payments') }} where amount <= 0\n" } },
    s3: { files: { 'models/staging/_unit_tests.yml': `unit_tests:
  - name: test_amount_in_euros
    model: stg_payments
    given:
      - input: source('raw', 'payments')
        rows: [{ id: 1, order_id: 1, payment_method: cash, amount_cents: 1250 }]
    expect:
      rows: [{ payment_id: 1, amount: 12.5 }]
` } },
  },
  'lab-governance': {
    s1: { files: { 'models/_models.yml': `version: 2
models:
  - name: dim_customers
    config: { contract: { enforced: true } }
    columns:
      - name: customer_id
        data_type: bigint
        constraints: [{ type: not_null }]
      - { name: full_name, data_type: varchar }
      - { name: email, data_type: varchar }
` } },
    s2: { files: {
      'models/_groups.yml': 'groups:\n  - name: customer_team\n    owner: { name: Customer team }\n',
      'models/_models.yml': `version: 2
models:
  - name: int_customers_clean
    config: { group: customer_team, access: private }
  - name: dim_customers
    config: { contract: { enforced: true }, group: customer_team }
    columns:
      - name: customer_id
        data_type: bigint
        constraints: [{ type: not_null }]
      - { name: full_name, data_type: varchar }
      - { name: email, data_type: varchar }
`,
    } },
  },
  'lab-documentation': {
    s1: { files: {
      'models/docs.md': '{% docs fct_orders %}\nOne row per order of the Northwind Coffee shops.\n{% enddocs %}\n',
      'models/_models.yml': "version: 2\nmodels:\n  - name: fct_orders\n    description: \"{{ doc('fct_orders') }}\"\n    columns:\n      - name: order_id\n        description: Primary key\n",
    } },
    s2: { files: { 'models/_exposures.yml': "exposures:\n  - name: orders_dashboard\n    type: dashboard\n    owner: { name: Ops team, email: ops@northwind.io }\n    depends_on: [ref('fct_orders')]\n" } },
    s3: { run: ['dbt run && dbt docs generate'] },
  },
  'lab-debugging': {
    s1: { files: { 'models/_sources.yml': 'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n    - name: orders\n    - name: payments\n' } },
    s2: { files: { 'macros/cents_to_euros.sql': '{% macro cents_to_euros(col) %}\n  ({{ col }} / 100.0)\n{% endmacro %}\n' } },
    s3: { run: ["sed -i 's/p.amout/p.amount/' models/fct_orders.sql"] },
  },
  'lab-slim-ci': {
    s1: { run: ['dbt build --target prod', 'mkdir -p prod-artifacts && cp target/manifest.json prod-artifacts/'] },
    s2: { files: { 'models/stg_payments.sql': "select id as payment_id, order_id, payment_method, amount_cents / 100.0 as amount from {{ source('raw','payments') }}\n" }, run: ['dbt build -s state:modified+ --state prod-artifacts --defer'] },
    s3: { run: [
      "cp models/fct_orders.sql /tmp/fct_orders.bak && sed -i 's/p.amount/p.missing_column/' models/fct_orders.sql",
      'dbt build || true',
      'cp /tmp/fct_orders.bak models/fct_orders.sql',
      'dbt retry',
    ] },
  },
  capstone: {
    m1: { run: ['git init && git add . && git commit -qm "Initial commit"'] },
    m2: { files: { 'models/staging/_sources.yml': SOURCES_ALL } },
    m3: { files: {
      'macros/cents_to_euros.sql': '{% macro cents_to_euros(col) %}round({{ col }} / 100.0, 2){% endmacro %}\n',
      'models/staging/stg_customers.sql': "select id as customer_id, first_name, last_name, lower(email) as email, nullif(country, '') as country, created_at from {{ source('raw', 'customers') }}\n",
      'models/staging/stg_orders.sql': "select id as order_id, customer_id, store_id, order_date, status from {{ source('raw', 'orders') }}\n",
      'models/staging/stg_order_items.sql': "select id as order_item_id, order_id, product_id, quantity from {{ source('raw', 'order_items') }}\n",
      'models/staging/stg_payments.sql': "select id as payment_id, order_id, payment_method, {{ cents_to_euros('amount_cents') }} as amount, created_at from {{ source('raw', 'payments') }}\n",
      'models/staging/stg_products.sql': "select id as product_id, name as product_name, category, {{ cents_to_euros('price_cents') }} as price from {{ source('raw', 'products') }}\n",
      'models/staging/stg_stores.sql': "select id as store_id, name as store_name, country, opened_at from {{ source('raw', 'stores') }}\n",
    } },
    m4: { files: { 'seeds/country_codes.csv': 'country_code,country_name\nFR,France\nBE,Belgium\nCH,Switzerland\nMA,Morocco\nCA,Canada\n' }, run: ['dbt seed'] },
    m5: { files: {
      'models/intermediate/int_order_totals.sql': `with items as (
  select i.order_id, sum(i.quantity * p.price) as items_amount
  from {{ ref('stg_order_items') }} i join {{ ref('stg_products') }} p using (product_id) group by 1
), paid as (
  select order_id, sum(amount) as paid_amount from {{ ref('stg_payments') }} group by 1
)
select o.order_id, coalesce(items.items_amount, 0) as items_amount, coalesce(paid.paid_amount, 0) as paid_amount
from {{ ref('stg_orders') }} o left join items using (order_id) left join paid using (order_id)\n`,
      'models/marts/fct_orders.sql': `{{ config(materialized='table') }}
select o.order_id, o.customer_id, o.store_id, o.order_date, o.status, t.items_amount, t.paid_amount
from {{ ref('stg_orders') }} o join {{ ref('int_order_totals') }} t using (order_id)\n`,
      'models/marts/dim_customers.sql': `{{ config(materialized='table') }}
select c.customer_id, c.first_name || ' ' || c.last_name as full_name, c.email, c.country,
  min(o.order_date) as first_order_date,
  cast(coalesce(sum(case when o.status = 'completed' then o.paid_amount end), 0) as double) as lifetime_value
from {{ ref('stg_customers') }} c left join {{ ref('fct_orders') }} o using (customer_id)
group by 1, 2, 3, 4\n`,
    } },
    m6: { files: {
      'models/marts/_marts.yml': `version: 2
models:
  - name: fct_orders
    description: One row per order with items and paid amounts.
    columns:
      - name: order_id
        description: Primary key.
        data_tests: [unique, not_null]
      - name: customer_id
        data_tests:
          - relationships:
              arguments: { to: ref('dim_customers'), field: customer_id }
  - name: dim_customers
    description: One row per customer with lifetime value.
    config: { contract: { enforced: true }, access: public }
    columns:
      - { name: customer_id, data_type: bigint, data_tests: [unique, not_null] }
      - { name: full_name, data_type: varchar }
      - { name: email, data_type: varchar }
      - { name: country, data_type: varchar }
      - { name: first_order_date, data_type: date }
      - { name: lifetime_value, data_type: double }
`,
      'tests/assert_paid_not_negative.sql': "select * from {{ ref('fct_orders') }} where paid_amount < 0\n",
      'models/staging/_unit_tests.yml': `unit_tests:
  - name: test_payment_in_euros
    model: stg_payments
    given:
      - input: source('raw', 'payments')
        rows: [{ id: 1, order_id: 1, payment_method: cash, amount_cents: 1250 }]
    expect:
      rows: [{ payment_id: 1, amount: 12.5 }]
`,
    }, run: ['dbt run'] },
    m7: { files: { 'snapshots/orders_snapshot.yml': "snapshots:\n  - name: orders_snapshot\n    relation: source('raw', 'orders')\n    config: { schema: snapshots, unique_key: id, strategy: check, check_cols: [status] }\n" }, run: ['dbt snapshot'] },
    m8: { files: { 'models/marts/fct_payments.sql': `{{ config(materialized='incremental', unique_key='payment_id') }}
select * from {{ ref('stg_payments') }}
{% if is_incremental() %} where created_at >= (select max(created_at) from {{ this }}) {% endif %}\n` } },
    m9: { files: { 'models/marts/customer_segments.py': `def model(dbt, session):
    dbt.config(materialized="table")
    df = dbt.ref("dim_customers").df()
    df["segment"] = df["lifetime_value"].apply(lambda v: "vip" if v > 50 else "regular")
    return df[["customer_id", "segment"]]
` } },
    m10: { files: { 'models/marts/_exposures.yml': "exposures:\n  - name: executive_dashboard\n    type: dashboard\n    owner: { name: Leadership, email: ceo@northwind.io }\n    depends_on: [ref('fct_orders'), ref('dim_customers')]\n" }, run: ['dbt run && dbt docs generate'] },
    m11: {},
    m12: { files: { '.github/workflows/dbt_ci.yml': `name: dbt-ci
on: pull_request
jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: pip install dbt-duckdb
      - run: python scripts/load_raw.py
      - run: dbt build -s state:modified+ --defer --state prod-artifacts
` } },
    m13: { run: ['git add -A && git commit -qm "Release v1.0.0" && git tag v1.0.0'] },
  },
};

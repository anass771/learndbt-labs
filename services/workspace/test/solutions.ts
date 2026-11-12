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
  // ── Part 0 and Part I (dbt-bible chapters 0 to 5) ──────────────────────────
  'lab-c00-workspace-tour': {
    s1: { run: ['dbt --version > versions.txt && duckdb --version >> versions.txt && git --version >> versions.txt'] },
    s2: { files: { 'study-plan.md': 'Exam date: 2026-12-15\nHours per week: 6\nPlan: 14 weeks\n' } },
  },
  'lab-c01-grain-dag': {
    s1: { files: { 'grain.yml': `customers: { type: dimension, grain: one row per customer, primary_key: id, foreign_keys: [] }
orders: { type: fact, grain: one row per order, primary_key: id, foreign_keys: [user_id] }
order_items: { type: fact, grain: one row per order line, primary_key: id, foreign_keys: [order_id, product_id] }
products: { type: dimension, grain: one row per product, primary_key: id, foreign_keys: [] }
payments: { type: fact, grain: one row per payment attempt, primary_key: id, foreign_keys: [orderid] }
order_items_surrogate_key: [order_id, product_id]
` } },
    s2: { files: { 'dag.yml': `stg_customers: [raw.customers]
stg_orders: [raw.orders]
stg_order_items: [raw.order_items]
stg_products: [raw.products]
stg_payments: [raw.payments]
fct_orders: [stg_orders, stg_payments, stg_order_items]
dim_customers: [stg_customers, fct_orders]
build_order: [stg_customers, stg_orders, stg_order_items, stg_products, stg_payments, fct_orders, dim_customers]
` } },
  },
  'lab-c02-command-line': {
    s1: { run: ['duckdb practice.duckdb < setup.sql > /dev/null', 'dbt --version > notes.txt && duckdb --version >> notes.txt'] },
    s2: { files: { 'answers.yml': 'amount_column: amount\namount_unit: cents\nfail_lines: 24\n' }, run: ['head -1 data/*.csv > headers.txt && cat headers.txt > /dev/null && rm headers.txt'] },
  },
  'lab-c03-git': {
    s1: {
      files: { '.gitignore': '# Python virtual environment\n.venv/\n\n# Database files\n*.duckdb\n*.duckdb.wal\n\n.DS_Store\n' },
      run: ['git config --global user.name "Learner" && git config --global user.email learner@example.com && git config --global init.defaultBranch main && git config --global pull.rebase false',
        'git init -q && git add .gitignore setup.sql data/ && git commit -qm "Add practice data and setup script"'],
    },
    s2: {
      run: [
        "mkdir -p queries && printf 'select status, count(*) as n_orders\\nfrom jaffle_shop.orders\\ngroup by status\\n' > queries/orders_by_status.sql && git add queries && git commit -qm 'Add orders by status query'",
        "printf 'order by n_orders desc\\n' >> queries/orders_by_status.sql && git commit -qam 'Sort statuses by number of orders'",
        "git switch -qc feature/revenue-query && printf \"select\\n    paymentmethod as payment_method,\\n    sum(amount) / 100 as revenue\\nfrom stripe.payments\\nwhere status = 'success'\\ngroup by paymentmethod\\norder by revenue desc\\n\" > queries/revenue_by_method.sql && git add queries && git commit -qm 'Add revenue by payment method query'",
        'git switch -q main && git merge -q feature/revenue-query && git branch -qd feature/revenue-query',
        "git switch -qc feature/customer-count && printf 'select count(*) as n_customers from jaffle_shop.customers\\n' > queries/customer_count.sql && git add queries && git commit -qm 'Add customer count'",
        "git switch -q main && printf '# Practice queries\\n' > README.md && git add README.md && git commit -qm 'Add README' && git merge -q --no-edit feature/customer-count && git branch -qd feature/customer-count",
      ],
    },
    s3: {
      run: [
        "git switch -qc feature/status-filter && sed -i \"2a where status <> 'placed'\" queries/orders_by_status.sql && git commit -qam 'Exclude placed orders'",
        "git switch -q main && sed -i \"2a where order_date >= '2025-07-01'\" queries/orders_by_status.sql && git commit -qam 'Only the second half of 2025'",
        "git merge feature/status-filter || true",
        "printf \"select status, count(*) as n_orders\\nfrom jaffle_shop.orders\\nwhere status <> 'placed'\\n  and order_date >= '2025-07-01'\\ngroup by status\\norder by n_orders desc\\n\" > queries/orders_by_status.sql && git add queries/orders_by_status.sql && git commit -qm \"Merge branch 'feature/status-filter'\"",
      ],
    },
    s4: {
      run: [
        'mkdir -p ~/remotes && git init -q --bare ~/remotes/dbt-course-practice.git && git remote add origin ~/remotes/dbt-course-practice.git && git push -qu origin main',
        "git switch -qc feature/top-customers && printf 'select user_id, count(*) as n_orders\\nfrom jaffle_shop.orders\\ngroup by user_id\\norder by n_orders desc\\nlimit 10\\n' > queries/top_customers.sql && git add queries && git commit -qm 'Add top customers query' && git push -qu origin feature/top-customers",
        "git switch -q main && git merge -q --no-ff feature/top-customers -m 'Merge pull request #1 from feature/top-customers' && git push -q origin main && git push -q origin --delete feature/top-customers && git branch -qd feature/top-customers",
      ],
    },
  },
  'lab-c04-sql-basics': {
    s1: { files: {
      'answers/q1_france.sql': "select count(*) from jaffle_shop.customers where country = 'France';\n",
      'answers/q2_cheap_food.sql': "select id, name, price_cents\nfrom jaffle_shop.products\nwhere category = 'food' and price_cents < 300\norder by price_cents;\n",
      'answers/q3_between.sql': "select count(*) from jaffle_shop.orders where order_date between '2025-10-01' and '2025-12-31';\n",
      'answers/q3_range.sql': "select count(*) from jaffle_shop.orders where order_date >= '2025-10-01' and order_date < '2026-01-01';\n",
      'answers/q4_second_a.sql': "select name from jaffle_shop.products where name like '_a%';\n",
    } },
    s2: { files: {
      'answers/q1_no_email.sql': 'select count(*) from jaffle_shop.customers where email is null;\n',
      'answers/q1_no_email_count.sql': 'select count(*) - count(email) from jaffle_shop.customers;\n',
      'answers/q2_big_payments.sql': "select id, amount / 100 as amount_dollars,\n    case when amount >= 5000 then 'big' else 'normal' end as size_label\nfrom stripe.payments\nwhere status = 'success'\norder by amount desc\nlimit 5;\n",
      'answers/q3_big_count.sql': "select count(*) from stripe.payments where status = 'success' and amount >= 5000;\n",
      'answers/q4_domains.sql': "select count(distinct split_part(lower(email), '@', 2)) from jaffle_shop.customers;\n",
    } },
    s3: { files: {
      'answers/q1_countries.sql': 'select country, count(*) as n_customers\nfrom jaffle_shop.customers\ngroup by country\nhaving count(*) > 15\norder by n_customers desc;\n',
      'answers/q2_top_months.sql': "select strftime(created, '%Y-%m') as month, sum(amount) / 100 as revenue\nfrom stripe.payments\nwhere status = 'success'\ngroup by 1\norder by revenue desc\nlimit 3;\n",
      'answers/q3_status_dates.sql': 'select status, count(*) as n_orders, min(order_date) as first_order_date, max(order_date) as last_order_date\nfrom jaffle_shop.orders\ngroup by status;\n',
    } },
  },
  'lab-c04-sql-joins': {
    s1: { files: {
      'answers/q1_left_join.sql': 'select c.id, c.first_name, count(*) as n_rows, count(o.id) as n_orders\nfrom jaffle_shop.customers c\nleft join jaffle_shop.orders o on o.user_id = c.id\nwhere c.id in (5, 96, 97)\ngroup by c.id, c.first_name\norder by c.id;\n',
      'answers/q2_category_sales.sql': 'select p.category, sum(oi.quantity) as units, sum(oi.quantity * p.price_cents) / 100 as sales\nfrom jaffle_shop.order_items oi\njoin jaffle_shop.products p on p.id = oi.product_id\ngroup by p.category\norder by sales desc;\n',
      'answers/q3_item_totals.sql': "select sum(oi.quantity * p.price_cents) / 100 as all_items,\n    sum(case when o.status = 'placed' then oi.quantity * p.price_cents end) / 100 as placed_items\nfrom jaffle_shop.order_items oi\njoin jaffle_shop.products p on p.id = oi.product_id\njoin jaffle_shop.orders o on o.id = oi.order_id;\n",
      'answers/fanout.md': 'Each payment row is repeated once per item line of its order, so the sum counts it several times.\n',
    } },
    s2: { files: {
      'answers/q1_not_exists.sql': 'select id from jaffle_shop.customers c\nwhere not exists (select 1 from jaffle_shop.orders o where o.user_id = c.id);\n',
      'answers/q2_anti_join.sql': 'select c.id from jaffle_shop.customers c\nleft join jaffle_shop.orders o on o.user_id = c.id\nwhere o.id is null;\n',
      'answers/q3_above_average.sql': "select count(*) from stripe.payments\nwhere status = 'success'\n  and amount > (select avg(amount) from stripe.payments where status = 'success');\n",
      'answers/q4_distribution.sql': "with orders_per_customer as (\n    select user_id, count(*) as number_of_orders\n    from jaffle_shop.orders\n    where status = 'completed'\n    group by user_id\n)\nselect number_of_orders, count(*) as n_customers\nfrom orders_per_customer\ngroup by number_of_orders\norder by number_of_orders;\n",
      'answers/q5_countries_cte.sql': 'with per_country as (\n    select country, count(*) as n_customers\n    from jaffle_shop.customers\n    group by country\n)\nselect * from per_country\nwhere n_customers >= 15\norder by n_customers desc;\n',
    } },
    s3: { files: {
      'answers/q1_customer_19.sql': 'select id, order_date,\n    lag(order_date) over (order by order_date, id) as previous_order_date,\n    lead(order_date) over (order by order_date, id) as next_order_date,\n    order_date - lag(order_date) over (order by order_date, id) as days_since_previous\nfrom jaffle_shop.orders\nwhere user_id = 19\norder by order_date, id;\n',
      'answers/q2_price_rank.sql': 'select name, category, price_cents,\n    dense_rank() over (partition by category order by price_cents desc) as price_rank\nfrom jaffle_shop.products\norder by category, price_rank;\n',
      'answers/q3_running_total.sql': "with monthly as (\n    select date_trunc('month', created) as month, sum(amount) / 100 as revenue\n    from stripe.payments\n    where status = 'success'\n    group by 1\n)\nselect month, revenue, sum(revenue) over (order by month) as running_total\nfrom monthly\norder by month;\n",
      'answers/q4_latest_cte.sql': 'with ranked as (\n    select *, row_number() over (partition by user_id order by order_date desc, id desc) as rn\n    from jaffle_shop.orders\n)\nselect * from ranked where rn = 1;\n',
      'answers/q4_latest_qualify.sql': 'select * from jaffle_shop.orders\nqualify row_number() over (partition by user_id order by order_date desc, id desc) = 1;\n',
      'answers/tie_breaker.md': 'Customer 16 has two orders on the same latest date, so without the tie-breaker the database may return either one.\n',
    } },
  },
  'lab-c04-sql-advanced': {
    s1: { run: [`duckdb practice.duckdb <<'SQL'
create schema sandbox;
create table sandbox.daily_revenue as select created as payment_date, sum(amount) as revenue_cents from stripe.payments where status = 'success' group by created;
create or replace table sandbox.daily_revenue as select created as payment_date, sum(amount) as revenue_cents from stripe.payments where status = 'success' group by created;
create table sandbox.order_status (order_id integer primary key, status varchar not null);
insert into sandbox.order_status select id, status from jaffle_shop.orders where id <= 3;
create table sandbox.status_updates as select * from (values (2, 'returned'), (4, 'completed')) as t(order_id, status);
merge into sandbox.order_status as target using sandbox.status_updates as updates on target.order_id = updates.order_id
when matched then update set status = updates.status when not matched then insert (order_id, status) values (updates.order_id, updates.status);
update sandbox.order_status set status = 'shipped' where order_id = 3;
delete from sandbox.order_status where status = 'returned';
SQL`] },
    s2: { run: [`duckdb practice.duckdb <<'SQL'
create table sandbox.orders_copy as select * from jaffle_shop.orders;
create view sandbox.order_count_view as select count(*) as n_orders from sandbox.orders_copy;
create table sandbox.order_count_table as select count(*) as n_orders from sandbox.orders_copy;
insert into sandbox.orders_copy (id, user_id, order_date, status, _loaded_at) values (301, 7, '2026-01-02', 'placed', '2026-01-02 09:00:00');
drop schema sandbox cascade;
SQL`] },
    s3: { files: {
      'legacy/revenue_by_country.sql': `SELECT C.COUNTRY, COUNT(DISTINCT X.ID) AS ORDERS, SUM(X.PAID)/100 AS REVENUE
FROM JAFFLE_SHOP.CUSTOMERS C, (
    SELECT O.ID, O.USER_ID,
        (SELECT SUM(P.AMOUNT) FROM STRIPE.PAYMENTS P
         WHERE P.ORDERID = O.ID AND P.STATUS = 'success') AS PAID
    FROM JAFFLE_SHOP.ORDERS O
    WHERE O.STATUS IN ('completed', 'shipped')) X
WHERE X.USER_ID = C.ID
AND C.ID NOT IN (SELECT USER_ID FROM JAFFLE_SHOP.ORDERS WHERE STATUS = 'returned')
GROUP BY C.COUNTRY
ORDER BY 3 DESC
`,
      'refactored/revenue_by_country.sql': `with

customers as (select * from jaffle_shop.customers),
orders as (select * from jaffle_shop.orders),
payments as (select * from stripe.payments),

order_payments as (
    select orderid as order_id, sum(amount) as paid_cents
    from payments where status = 'success' group by orderid
),

customers_with_returns as (
    select distinct user_id as customer_id from orders where status = 'returned'
),

valid_orders as (
    select orders.id as order_id, orders.user_id as customer_id, order_payments.paid_cents
    from orders left join order_payments on orders.id = order_payments.order_id
    where orders.status in ('completed', 'shipped')
),

final as (
    select customers.country, count(distinct valid_orders.order_id) as orders, sum(valid_orders.paid_cents) / 100 as revenue
    from valid_orders
    inner join customers on valid_orders.customer_id = customers.id
    left join customers_with_returns on customers.id = customers_with_returns.customer_id
    where customers_with_returns.customer_id is null
    group by customers.country
)

select * from final order by revenue desc
`,
    } },
    s4: {
      files: {
        'queries/customer_orders.sql': `with
customers as (select id as customer_id, first_name, last_name from jaffle_shop.customers),
orders as (select id as order_id, user_id as customer_id, order_date from jaffle_shop.orders),
payments as (select orderid as order_id, status, amount from stripe.payments),
order_payments as (select order_id, sum(amount) as amount_cents from payments where status = 'success' group by order_id),
customer_orders as (
    select customer_id, min(order_date) as first_order_date, max(order_date) as most_recent_order_date, count(order_id) as number_of_orders
    from orders group by customer_id
),
customer_payments as (
    select orders.customer_id, sum(order_payments.amount_cents) as lifetime_value_cents
    from orders inner join order_payments on orders.order_id = order_payments.order_id
    group by orders.customer_id
),
final as (
    select customers.customer_id, customers.first_name, customers.last_name,
        customer_orders.first_order_date, customer_orders.most_recent_order_date,
        coalesce(customer_orders.number_of_orders, 0) as number_of_orders,
        coalesce(customer_payments.lifetime_value_cents, 0) / 100 as lifetime_value
    from customers
    left join customer_orders on customers.customer_id = customer_orders.customer_id
    left join customer_payments on customers.customer_id = customer_payments.customer_id
)
select * from final
order by customer_id;
`,
        'queries/notes.md': 'One placed order (16.0 dollars) has no successful payment yet; a relationships test from orders to payments would show it.\n',
      },
      run: ['git -c user.name=Learner -c user.email=learner@example.com add queries/customer_orders.sql && git -c user.name=Learner -c user.email=learner@example.com commit -qm "Add customer orders report"'],
    },
  },
  'lab-c05-yaml-jinja': {
    s1: { files: { 'broken.yml': `version: 2

models:
  - name: stg_payments
    description: "Payments from Stripe: one row per payment"
    columns:
      - name: payment_id
        data_tests:
          - unique
          - not_null
      - name: amount_usd
        description: "Amount in dollars"
      - name: status
        data_tests:
          - accepted_values:
              arguments:
                values: ['success', 'fail']
    config:
      schema: "{{ target.schema }}"
` } },
    s2: { files: {
      'render.py': '# render.py -- render a Jinja template file and print the result\nimport sys\nfrom jinja2 import Template\n\ntext = open(sys.argv[1]).read()\nprint(Template(text).render())\n',
      'hello.sql': '{%- set shop_name = "jaffle shop" -%}\n{%- set min_amount = 1000 -%}\n-- report for {{ shop_name | upper }}\nselect * from stripe.payments where amount >= {{ min_amount }}\n',
      'env_limit.sql': '{% set env = "prod" %}\nselect * from jaffle_shop.orders\n{% if env == "dev" %}limit 10{% endif %}\n',
    } },
    s3: {
      files: { 'pivot.sql': `{%- set methods = ["credit_card", "coupon", "bank_transfer", "gift_card"] -%}
select
    orderid as order_id,
    {%- for m in methods %}
    sum(case when paymentmethod = '{{ m }}' then amount else 0 end)
        as {{ m }}_amount
    {%- if not loop.last %},{% endif %}
    {%- endfor %}
from stripe.payments
where status = 'success'
group by orderid
order by orderid
` },
      run: ['python3 render.py pivot.sql > pivot_compiled.sql'],
    },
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
    s2: { files: { 'models/stg_payments.sql': "select id as payment_id, order_id, payment_method, amount_cents / 100.0 as amount from {{ source('raw','payments') }}\n" }, run: ['dbt build -s state:modified.body+ --state prod-artifacts --defer'] },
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

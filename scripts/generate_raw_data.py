"""Deterministic generator for the fictional 'Northwind Coffee' lab dataset.

Run: python3 scripts/generate_raw_data.py
Writes CSV files into content/templates/dbt_base/data/raw/.
"""
import csv
import random
from datetime import date, timedelta
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "content/templates/dbt_base/data/raw"
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(42)

FIRST = ["Lina", "Hugo", "Sara", "Yanis", "Emma", "Adam", "Chloe", "Noah", "Ines", "Leo",
         "Jade", "Rayan", "Lea", "Nael", "Zoe", "Amir", "Lou", "Sami", "Alice", "Omar"]
LAST = ["Martin", "Bernard", "Dubois", "Moreau", "Laurent", "Simon", "Michel", "Garcia",
        "Roux", "Fournier", "Benali", "Lefevre", "Mercier", "Haddad", "Blanc"]
COUNTRIES = ["FR", "FR", "FR", "BE", "CH", "MA", "CA"]

stores = [(1, "Paris Bastille", "FR", "2021-03-01"), (2, "Lyon Part-Dieu", "FR", "2021-09-15"),
          (3, "Bruxelles Centre", "BE", "2022-05-02"), (4, "Casablanca Maarif", "MA", "2023-01-10")]
products = [
    (1, "Espresso", "coffee", 250), (2, "Flat White", "coffee", 420), (3, "Cappuccino", "coffee", 390),
    (4, "Cold Brew", "coffee", 450), (5, "Matcha Latte", "tea", 480), (6, "Chai Latte", "tea", 460),
    (7, "Croissant", "bakery", 180), (8, "Cookie", "bakery", 220), (9, "Banana Bread", "bakery", 320),
    (10, "Beans 250g Ethiopia", "retail", 1450), (11, "Beans 250g Colombia", "retail", 1350),
    (12, "Reusable Cup", "retail", 1200),
]

def w(name, header, rows):
    with open(OUT / f"{name}.csv", "w", newline="") as f:
        cw = csv.writer(f)
        cw.writerow(header)
        cw.writerows(rows)

customers = []
start = date(2023, 1, 1)
for i in range(1, 61):
    fn, ln = rng.choice(FIRST), rng.choice(LAST)
    email = f"{fn}.{ln}{i}@example.com".lower()
    # a few dirty values on purpose (uppercase emails, missing country) for cleaning exercises
    if i % 13 == 0:
        email = email.upper()
    country = "" if i % 17 == 0 else rng.choice(COUNTRIES)
    created = start + timedelta(days=rng.randint(0, 400))
    customers.append((i, fn, ln, email, country, created.isoformat()))
w("raw_customers", ["id", "first_name", "last_name", "email", "country", "created_at"], customers)

orders, items, payments = [], [], []
pay_id = 1
item_id = 1
STATUSES = ["completed"] * 8 + ["returned", "pending", "cancelled"]
for oid in range(1, 251):
    cust = rng.randint(1, 60)
    created = date.fromisoformat(customers[cust - 1][5])
    od = created + timedelta(days=rng.randint(0, 300))
    status = rng.choice(STATUSES)
    store = rng.randint(1, 4)
    orders.append((oid, cust, store, od.isoformat(), status))
    total = 0
    for _ in range(rng.randint(1, 3)):
        p = rng.choice(products)
        q = rng.randint(1, 3)
        items.append((item_id, oid, p[0], q))
        item_id += 1
        total += p[3] * q
    if status == "cancelled":
        continue
    # some orders are split between gift card and card
    if rng.random() < 0.12:
        part = total // 2
        payments.append((pay_id, oid, "gift_card", part, od.isoformat()))
        pay_id += 1
        payments.append((pay_id, oid, "credit_card", total - part, od.isoformat()))
        pay_id += 1
    else:
        payments.append((pay_id, oid, rng.choice(["credit_card", "credit_card", "apple_pay", "cash"]), total, od.isoformat()))
        pay_id += 1

w("raw_orders", ["id", "customer_id", "store_id", "order_date", "status"], orders)
w("raw_order_items", ["id", "order_id", "product_id", "quantity"], items)
w("raw_payments", ["id", "order_id", "payment_method", "amount_cents", "created_at"], payments)
w("raw_products", ["id", "name", "category", "price_cents"], products)
w("raw_stores", ["id", "name", "country", "opened_at"], stores)
print("written to", OUT)

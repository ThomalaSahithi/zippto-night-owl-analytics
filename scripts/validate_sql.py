#!/usr/bin/env python3
"""Standalone SQLite validation script for the ACTUAL submitted SQL files.

Reads sql/01_cleaning_pipeline.sql and sql/06_all_12_answers.sql directly from disk,
loads the raw CSV/JSON dataset into SQLite, executes every statement verbatim, and asserts
every answer matches src/data/zipptoAnalytics.json with zero discrepancy.

Usage:
    python3 scripts/validate_sql.py
    ZIPPTO_DATA_DIR=/path/to/csvs python3 scripts/validate_sql.py
"""
import csv
import json
import os
import re
import sqlite3
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.environ.get("ZIPPTO_DATA_DIR", os.path.join(ROOT_DIR, "public", "assets", "aistudio"))
SQL_PIPELINE = os.path.join(ROOT_DIR, "sql", "01_cleaning_pipeline.sql")
SQL_ANSWERS = os.path.join(ROOT_DIR, "sql", "06_all_12_answers.sql")
JSON_PATH = os.path.join(ROOT_DIR, "src", "data", "zipptoAnalytics.json")


def resolve_file(hashed_name: str, plain_name: str) -> str:
    p1 = os.path.join(DATA_DIR, hashed_name)
    if os.path.exists(p1):
        return p1
    p2 = os.path.join(DATA_DIR, plain_name)
    if os.path.exists(p2):
        return p2
    raise FileNotFoundError(f"Could not find {hashed_name} or {plain_name} in {DATA_DIR}")


def parse_numbered_queries(sql_text: str) -> dict[int, str]:
    """Split sql/06_all_12_answers.sql into {1: sql1, ..., 12: sql12} by `-- Q<N>:` markers."""
    chunks = re.split(r"(?=^-- Q\d+:)", sql_text, flags=re.MULTILINE)
    queries: dict[int, str] = {}
    for chunk in chunks:
        m = re.match(r"^-- Q(\d+):", chunk)
        if not m:
            continue
        qnum = int(m.group(1))
        sql_lines = [line for line in chunk.splitlines() if not line.strip().startswith("--")]
        stmt = "\n".join(sql_lines).strip()
        if stmt:
            queries[qnum] = stmt
    return queries


def main() -> None:
    if not os.path.exists(SQL_PIPELINE) or not os.path.exists(SQL_ANSWERS):
        print("ERROR: Missing SQL files under sql/", file=sys.stderr)
        sys.exit(1)

    with open(JSON_PATH) as f:
        expected = json.load(f)

    try:
        cost_sheet_path = resolve_file("cost_sheet_fc6edd85.json", "cost_sheet.json")
        orders_path = resolve_file("orders_edc4f4fe.csv", "orders.csv")
        stores_path = resolve_file("stores_1cb78671.csv", "stores.csv")
        exp_path = resolve_file("experiment_assignment_93f293de.csv", "experiment_assignment.csv")
        rider_path = resolve_file("cost_rider_by_hour_4f8ba651.csv", "cost_rider_by_hour.csv")
    except FileNotFoundError as exc:
        print(f"FAIL: Raw dataset unavailable ({exc})", file=sys.stderr)
        print(
            "Required files in public/assets/aistudio/ (or set ZIPPTO_DATA_DIR): "
            "orders.csv, stores.csv, experiment_assignment.csv, cost_rider_by_hour.csv, cost_sheet.json",
            file=sys.stderr,
        )
        print("See README.md 'Dataset Download & Extraction' for setup commands.", file=sys.stderr)
        sys.exit(1)

    with open(cost_sheet_path) as f:
        cs = json.load(f)

    conn = sqlite3.connect(":memory:")
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE raw_orders (
            order_id TEXT, customer_id TEXT, store_id TEXT, rider_id TEXT,
            city TEXT, created_at TEXT, source_system TEXT, status TEXT,
            gmv TEXT, discount TEXT, delivery_fee TEXT, promo_code TEXT,
            promised_minutes TEXT, delivered_minutes TEXT, is_test TEXT
        )
        """
    )
    with open(orders_path, newline="") as f:
        cur.executemany(
            "INSERT INTO raw_orders VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [
                (
                    r["order_id"], r["customer_id"], r["store_id"], r["rider_id"],
                    r["city"], r["created_at"], r["source_system"], r["status"],
                    r["gmv"], r["discount"], r["delivery_fee"], r["promo_code"],
                    r["promised_minutes"], r["delivered_minutes"], r["is_test"],
                )
                for r in csv.DictReader(f)
            ],
        )

    cur.execute("CREATE TABLE stores (store_id TEXT PRIMARY KEY, city TEXT, night_enabled TEXT)")
    with open(stores_path, newline="") as f:
        cur.executemany(
            "INSERT INTO stores VALUES (?,?,?)",
            [(r["store_id"], r["city"], r["night_enabled"]) for r in csv.DictReader(f)],
        )

    cur.execute("CREATE TABLE experiment_assignment (customer_id TEXT PRIMARY KEY, experiment_group TEXT)")
    with open(exp_path, newline="") as f:
        cur.executemany(
            "INSERT INTO experiment_assignment VALUES (?,?)",
            [(r["customer_id"], r["experiment_group"]) for r in csv.DictReader(f)],
        )

    cur.execute("CREATE TABLE cost_rider_by_hour (hour INTEGER PRIMARY KEY, rider_cost_per_order REAL)")
    with open(rider_path, newline="") as f:
        cur.executemany(
            "INSERT INTO cost_rider_by_hour VALUES (?,?)",
            [(int(r["hour"]), float(r["rider_cost_per_order"])) for r in csv.DictReader(f)],
        )

    cur.execute(
        "CREATE TABLE cost_sheet (gross_margin_on_goods REAL, packaging_cost_per_order REAL, night_store_cost_per_store_per_night_inr REAL)"
    )
    cur.execute(
        "INSERT INTO cost_sheet VALUES (?,?,?)",
        (
            float(cs["gross_margin_on_goods"]),
            float(cs["packaging_cost_per_order"]),
            float(cs["night_store_cost_per_store_per_night_inr"]),
        ),
    )

    print(f"SQLite version: {sqlite3.sqlite_version}")
    print(f"Executing {os.path.relpath(SQL_PIPELINE, ROOT_DIR)} ...")
    with open(SQL_PIPELINE) as f:
        cur.executescript(f.read())

    print(f"Validating all 12 queries in {os.path.relpath(SQL_ANSWERS, ROOT_DIR)} against zipptoAnalytics.json ...")
    with open(SQL_ANSWERS) as f:
        queries = parse_numbered_queries(f.read())
    assert sorted(queries.keys()) == list(range(1, 13)), f"Expected Q1..Q12, got {sorted(queries.keys())}"

    res = {qnum: cur.execute(sql).fetchall() for qnum, sql in queries.items()}
    meta = expected["meta"]
    q2_expected = [(c["city"], round(c["net_gmv"], 2)) for c in expected["questions_12"][1]["ranked_cities"]]
    exp_night = next(m for m in expected["experiment"]["metrics"] if m["key"] == "night_orders_per_user")

    checks = [
        (1, res[1][0][0] == meta["delivered_all_16w"], f"{res[1][0][0]:,} == {meta['delivered_all_16w']:,}"),
        (2, [(r[0], r[1]) for r in res[2]] == q2_expected, f"{res[2]}"),
        (3, abs(res[3][0][0] - round(expected["questions_12"][2]["raw_value"], 2)) < 1e-9, f"{res[3][0][0]}%"),
        (
            4,
            {r[0]: r[1] for r in res[4]} == {"Night": meta["night_aov"], "Day": meta["day_aov"]},
            f"{res[4]}",
        ),
        (
            5,
            {r[0]: r[1] for r in res[5]} == {"Night": meta["night_on_time_pct"], "Day": meta["day_on_time_pct"]},
            f"{res[5]}",
        ),
        (
            6,
            abs({r[0]: r[1] for r in res[6]}["Night"] - meta["night_cm_per_order"]) < 0.01
            and abs({r[0]: r[1] for r in res[6]}["Day"] - meta["day_cm_per_order"]) < 0.01,
            f"{res[6]}",
        ),
        (
            7,
            res[7][0][0] == expected["city_breakeven"][0]["city"]
            and abs(res[7][0][1] - expected["city_breakeven"][0]["cm_per_order"]) < 0.01,
            f"{res[7]}",
        ),
        (8, abs(res[8][0][0] - expected["customers"]["night_repeat_rate_pct"]) < 1e-9, f"{res[8][0][0]}%"),
        (
            9,
            {r[0]: r[1] for r in res[9]}
            == {"Night": meta["night_refund_rate_pct"], "Day": meta["day_refund_rate_pct"]},
            f"{res[9]}",
        ),
        (10, res[10][0][0] == meta["dup_rows_removed"], f"{res[10][0][0]:,}"),
        (11, res[11][0][0] == meta["raw_utc_rows"], f"{res[11][0][0]:,}"),
        (
            12,
            abs({r[0]: r[3] for r in res[12]}["free_delivery"] - round(exp_night["treatment"], 4)) < 1e-4
            and abs({r[0]: r[3] for r in res[12]}["control"] - round(exp_night["control"], 4)) < 1e-4,
            f"{res[12]}",
        ),
    ]

    all_ok = True
    for qnum, ok, detail in checks:
        status = "PASS" if ok else "FAIL"
        if not ok:
            all_ok = False
        print(f"  Q{qnum:02d} [{status}] {detail}")

    # Additional store-night cost reconciliation check directly in SQLite
    sn_tot = cur.execute("SELECT COUNT(*), SUM(CASE WHEN night_orders = 0 THEN 1 ELSE 0 END), SUM(fixed_store_cost) FROM store_nights").fetchone()
    sn_ok = sn_tot[0] == meta["total_store_nights"] and abs(sn_tot[2] - meta["fixed_night_store_cost_total"]) < 1e-6
    print(
        f"  store_nights [{'PASS' if sn_ok else 'FAIL'}] count={sn_tot[0]}, zero_order_nights={sn_tot[1]}, fixed_cost_total=INR {sn_tot[2]:,.2f}"
    )
    if not sn_ok:
        all_ok = False

    conn.close()
    if not all_ok:
        print("VALIDATION FAILED: one or more checks did not match zipptoAnalytics.json", file=sys.stderr)
        sys.exit(1)
    print("ALL 12 SUBMITTED SQLITE QUERIES MATCH zipptoAnalytics.json (100% PASS)")


if __name__ == "__main__":
    main()

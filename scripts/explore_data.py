import csv
import json
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

DATA_DIR = "public/assets/aistudio"
IST = timezone(timedelta(hours=5, minutes=30))
LAUNCH_IST = datetime(2026, 9, 28, 0, 0, 0, tzinfo=IST)

print("=== 1. DIMENSION TABLES ===")
with open(f"{DATA_DIR}/stores_1cb78671.csv", newline="") as f:
    stores = list(csv.DictReader(f))
print(f"stores: {len(stores)}, night_enabled={sum(1 for s in stores if s['night_enabled']=='True')}")
print("stores by city:", Counter((s['city'], s['night_enabled']) for s in stores))
store_map = {s['store_id']: s for s in stores}

with open(f"{DATA_DIR}/riders_08f1467a.csv", newline="") as f:
    riders = list(csv.DictReader(f))
print(f"riders: {len(riders)}, unique={len(set(r['rider_id'] for r in riders))}")

with open(f"{DATA_DIR}/customers_27f8a912.csv", newline="") as f:
    customers = list(csv.DictReader(f))
print(f"customers: {len(customers)}, unique={len(set(c['customer_id'] for c in customers))}")
print("customer cities:", Counter(c['city'] for c in customers))
cust_dates = [c['signup_date'] for c in customers]
print(f"customer signup range: {min(cust_dates)} .. {max(cust_dates)}")

with open(f"{DATA_DIR}/experiment_assignment_93f293de.csv", newline="") as f:
    exp = list(csv.DictReader(f))
print(f"experiment: {len(exp)}, unique={len(set(e['customer_id'] for e in exp))}")
print("exp groups:", Counter(e['experiment_group'] for e in exp))
print("exp assigned_at:", Counter(e['assigned_at'] for e in exp))

cust_ids = set(c['customer_id'] for c in customers)
exp_ids = set(e['customer_id'] for e in exp)
print(f"cust - exp: {len(cust_ids - exp_ids)}, exp - cust: {len(exp_ids - cust_ids)}")

print("\n=== 2. ORDERS.CSV RAW PROFILE ===")
statuses = Counter()
source_sys = Counter()
cities = Counter()
is_test_c = Counter()
promo_c = Counter()
promised_c = Counter()
deliv_fee_c = Counter()
ts_patterns = Counter()
src_vs_ts = Counter()
neg_gmv_by_status = Counter()
zero_gmv_by_status = Counter()

seen_full_row = set()
exact_full_dups = 0
seen_id_status = set()
id_status_dups = 0
id_status_dup_by_status = Counter()

order_id_counts = Counter()
order_id_statuses = defaultdict(list)

null_counts = Counter()
total_rows = 0

sample_utc = []
sample_ist = []
sample_refund = []
sample_test = []
sample_cancel = []
sample_neg_other = []

with open(f"{DATA_DIR}/orders_edc4f4fe.csv", newline="") as f:
    reader = csv.reader(f)
    header = next(reader)
    print("header:", header)
    for row in reader:
        total_rows += 1
        row_t = tuple(row)
        if row_t in seen_full_row:
            exact_full_dups += 1
        else:
            seen_full_row.add(row_t)

        oid, cid, sid, rid, city, cat, src, st, gmv_s, disc_s, dfee_s, promo, prom_s, deliv_s, itest = row
        for col, val in zip(header, row):
            if val == "" or val.lower() in ("null", "none", "nan"):
                null_counts[col] += 1

        statuses[st] += 1
        source_sys[src] += 1
        cities[city] += 1
        is_test_c[itest] += 1
        promo_c[promo] += 1
        promised_c[prom_s] += 1
        deliv_fee_c[dfee_s] += 1

        has_z = cat.endswith("Z")
        has_t = "T" in cat
        has_plus = "+" in cat
        pat = f"T={has_t}|Z={has_z}|+={has_plus}|len={len(cat)}"
        ts_patterns[pat] += 1
        src_vs_ts[(src, pat)] += 1

        if (oid, st) in seen_id_status:
            id_status_dups += 1
            id_status_dup_by_status[st] += 1
        else:
            seen_id_status.add((oid, st))

        order_id_counts[oid] += 1
        order_id_statuses[oid].append(st)

        gmv = float(gmv_s)
        if gmv < 0:
            neg_gmv_by_status[st] += 1
            if st != "REFUNDED" and len(sample_neg_other) < 5:
                sample_neg_other.append(row)
        elif gmv == 0:
            zero_gmv_by_status[st] += 1

        if has_z and len(sample_utc) < 3:
            sample_utc.append(row)
        if not has_z and len(sample_ist) < 3:
            sample_ist.append(row)
        if st == "REFUNDED" and len(sample_refund) < 5:
            sample_refund.append(row)
        if itest == "True" and len(sample_test) < 5:
            sample_test.append(row)
        if st not in ("DELIVERED", "REFUNDED") and len(sample_cancel) < 5:
            sample_cancel.append(row)

print(f"Total raw rows: {total_rows}")
print(f"Exact full-row duplicates: {exact_full_dups}")
print(f"(order_id, status) duplicates: {id_status_dups} by status: {id_status_dup_by_status}")
print(f"Unique order_ids: {len(order_id_counts)}")
print(f"Statuses: {statuses}")
print(f"Source systems: {source_sys}")
print(f"City spellings ({len(cities)}): {cities}")
print(f"is_test: {is_test_c}")
print(f"promo_code: {promo_c}")
print(f"promised_minutes: {promised_c}")
print(f"delivery_fee: {deliv_fee_c}")
print(f"Timestamp patterns: {ts_patterns}")
print(f"source_system vs ts_pattern: {src_vs_ts}")
print(f"neg GMV by status: {neg_gmv_by_status}")
print(f"zero GMV by status: {zero_gmv_by_status}")
print(f"Null/empty counts: {null_counts}")
print("\nSample UTC:", sample_utc[:2])
print("Sample IST:", sample_ist[:2])
print("Sample REFUNDED:", sample_refund[:3])
print("Sample is_test=True:", sample_test[:3])
print("Sample other status:", sample_cancel[:3])
print("Sample neg non-refund:", sample_neg_other[:3])

# Check id_status dups where row differs slightly
if id_status_dups != exact_full_dups:
    print(f"\nWARNING: id_status_dups ({id_status_dups}) != exact_full_dups ({exact_full_dups})!")
    first_seen = {}
    diff_examples = []
    with open(f"{DATA_DIR}/orders_edc4f4fe.csv", newline="") as f:
        reader = csv.reader(f)
        next(reader)
        for row in reader:
            key = (row[0], row[7])
            if key in first_seen:
                if first_seen[key] != row:
                    diff_examples.append((first_seen[key], row))
            else:
                first_seen[key] = row
    print(f"Number of differing (order_id, status) dup pairs: {len(diff_examples)}")
    for a, b in diff_examples[:5]:
        print("  A:", a)
        print("  B:", b)

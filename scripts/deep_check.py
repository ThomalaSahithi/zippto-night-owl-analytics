import csv
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

DATA_DIR = "public/assets/aistudio"
IST = timezone(timedelta(hours=5, minutes=30))
LAUNCH_IST = datetime(2026, 9, 28, 0, 0, 0, tzinfo=IST)

CITY_MAP = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "blr": "Bengaluru",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "gurugram": "Gurugram",
    "gurgaon": "Gurugram",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
}

def canon_city(c):
    return CITY_MAP[c.strip().lower()]

def parse_ts_ist(ts_str, src):
    if src == "legacy_pos" or ts_str.endswith("Z"):
        dt_utc = datetime.strptime(ts_str.rstrip("Z"), "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
        return dt_utc.astimezone(IST), True
    else:
        dt_ist = datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S").replace(tzinfo=IST)
        return dt_ist, False

rows = []
with open(f"{DATA_DIR}/orders_edc4f4fe.csv", newline="") as f:
    reader = csv.DictReader(f)
    for r in reader:
        dt_ist, is_utc = parse_ts_ist(r["created_at"], r["source_system"])
        r["dt_ist"] = dt_ist
        r["is_utc"] = is_utc
        r["city_raw"] = r["city"]
        r["city_clean"] = canon_city(r["city"])
        r["gmv_f"] = float(r["gmv"])
        r["disc_f"] = float(r["discount"])
        r["dfee_f"] = float(r["delivery_fee"])
        r["prom_i"] = int(r["promised_minutes"])
        r["deliv_f"] = float(r["delivered_minutes"]) if r["delivered_minutes"] != "" else None
        rows.append(r)

print(f"Total raw rows: {len(rows)}")
print(f"Raw UTC rows (legacy_pos / Z): {sum(1 for r in rows if r['is_utc'])}")
print(f"Raw city spelling corrections needed: {sum(1 for r in rows if r['city_raw'] != r['city_clean'])}")

# Check test orders beyond is_test == 'True'
test_cids = Counter(r["customer_id"] for r in rows if "test" in r["customer_id"].lower() or "qa" in r["customer_id"].lower())
test_oids = sum(1 for r in rows if r["order_id"].startswith("T"))
print("Test-like customer_ids:", test_cids)
print("order_id starting with T:", test_oids)
print("is_test==True:", sum(1 for r in rows if r["is_test"] == "True"))
print("is_test==True and dup order_id:", sum(1 for r in rows if r["is_test"] == "True") - len(set(r["order_id"] for r in rows if r["is_test"] == "True")))
print("is_test==True by status:", Counter(r["status"] for r in rows if r["is_test"] == "True"))
print("is_test==True and is_utc:", sum(1 for r in rows if r["is_test"] == "True" and r["is_utc"]))

# Check if order_id uniquely identifies rows after normalization
by_oid = defaultdict(list)
for r in rows:
    by_oid[r["order_id"]].append(r)

multi_oid = {k: v for k, v in by_oid.items() if len(v) > 1}
print(f"\norder_ids appearing >1 time: {len(multi_oid)}, extra rows: {sum(len(v)-1 for v in multi_oid.values())}")
mismatched_fields = Counter()
for oid, grp in multi_oid.items():
    base = grp[0]
    for other in grp[1:]:
        for k in ["customer_id", "store_id", "rider_id", "city_clean", "dt_ist", "status", "gmv_f", "disc_f", "dfee_f", "promo_code", "prom_i", "deliv_f", "is_test"]:
            if base[k] != other[k]:
                mismatched_fields[k] += 1
print("Field mismatches among duplicate order_ids (after city+ts norm):", mismatched_fields)

# Deduplicate keeping first occurrence (prefer non-UTC? They are identical after normalization!)
seen = set()
dedup = []
dup_removed = 0
for r in rows:
    if r["order_id"] in seen:
        dup_removed += 1
        continue
    seen.add(r["order_id"])
    dedup.append(r)
print(f"After dedup on order_id: {len(dedup)} (removed {dup_removed})")

# Separate test orders
clean_all = [r for r in dedup if r["is_test"] != "True"]
test_removed = len(dedup) - len(clean_all)
print(f"After removing test orders: {len(clean_all)} (removed {test_removed})")
print("Statuses in clean_all:", Counter(r["status"] for r in clean_all))

# Check timestamps range and store-night dates
min_dt = min(r["dt_ist"] for r in clean_all)
max_dt = max(r["dt_ist"] for r in clean_all)
print(f"IST timestamp range: {min_dt} .. {max_dt}")

# Check negative/invalid values
print("Negative GMV in DELIVERED/CANCELLED:", sum(1 for r in clean_all if r["status"] != "REFUNDED" and r["gmv_f"] <= 0))
print("Positive GMV in REFUNDED:", sum(1 for r in clean_all if r["status"] == "REFUNDED" and r["gmv_f"] >= 0))
print("Missing delivered_minutes in DELIVERED:", sum(1 for r in clean_all if r["status"] == "DELIVERED" and r["deliv_f"] is None))
print("Non-positive delivered_minutes:", sum(1 for r in clean_all if r["deliv_f"] is not None and r["deliv_f"] <= 0))
print("Negative discount:", sum(1 for r in clean_all if r["disc_f"] < 0))
print("Negative delivery_fee:", sum(1 for r in clean_all if r["dfee_f"] < 0))
print("Discount > GMV (all rows, incl. negative refunds):", sum(1 for r in clean_all if r["disc_f"] > r["gmv_f"]))
print("Discount > GMV (DELIVERED only):", sum(1 for r in clean_all if r["status"] == "DELIVERED" and r["disc_f"] > r["gmv_f"]))
print("Max DELIVERED IST:", max(r["dt_ist"] for r in clean_all if r["status"] == "DELIVERED"))
print("Max REFUNDED IST:", max(r["dt_ist"] for r in clean_all if r["status"] == "REFUNDED"))

# Check refunds linking to delivered orders
delivered_map = {r["order_id"]: r for r in clean_all if r["status"] == "DELIVERED"}
cancelled_map = {r["order_id"]: r for r in clean_all if r["status"] == "CANCELLED"}
refunds = [r for r in clean_all if r["status"] == "REFUNDED"]
print(f"\nRefunds total: {len(refunds)}")
print("Refund order_ids ending in -R:", sum(1 for r in refunds if r["order_id"].endswith("-R")))
base_in_deliv = 0
base_in_cancel = 0
base_missing = 0
refund_gt_gmv = 0
refund_eq_gmv = 0
refund_partial = 0
refund_same_hour_band = 0
for r in refunds:
    base_id = r["order_id"][:-2] if r["order_id"].endswith("-R") else r["order_id"]
    if base_id in delivered_map:
        base_in_deliv += 1
        d = delivered_map[base_id]
        if abs(r["gmv_f"]) > d["gmv_f"] + 0.01:
            refund_gt_gmv += 1
        elif abs(abs(r["gmv_f"]) - d["gmv_f"]) <= 0.01:
            refund_eq_gmv += 1
        else:
            refund_partial += 1
        if (0 <= r["dt_ist"].hour < 4) == (0 <= d["dt_ist"].hour < 4):
            refund_same_hour_band += 1
    elif base_id in cancelled_map:
        base_in_cancel += 1
    else:
        base_missing += 1
print(f"Refund links -> delivered:{base_in_deliv}, cancelled:{base_in_cancel}, missing:{base_missing}")
print(f"Refund amounts -> full:{refund_eq_gmv}, partial:{refund_partial}, >gmv:{refund_gt_gmv}")
print(f"Refund same night/day band as parent order: {refund_same_hour_band}/{base_in_deliv}")
refund_base_counts = Counter(r["order_id"][:-2] for r in refunds if r["order_id"].endswith("-R"))
print("Max refunds per parent order:", max(refund_base_counts.values()) if refund_base_counts else 0)

# Check referential integrity
with open(f"{DATA_DIR}/stores_1cb78671.csv", newline="") as f:
    stores = {s["store_id"]: s for s in csv.DictReader(f)}
with open(f"{DATA_DIR}/riders_08f1467a.csv", newline="") as f:
    riders = {rd["rider_id"]: rd for rd in csv.DictReader(f)}
with open(f"{DATA_DIR}/customers_27f8a912.csv", newline="") as f:
    customers = {c["customer_id"]: c for c in csv.DictReader(f)}

print("\nReferential integrity (delivered):")
print("Unknown store_id:", sum(1 for r in delivered_map.values() if r["store_id"] not in stores))
print("Unknown rider_id:", sum(1 for r in delivered_map.values() if r["rider_id"] not in riders))
print("Unknown customer_id:", sum(1 for r in delivered_map.values() if r["customer_id"] not in customers))
print("City mismatch order vs store:", sum(1 for r in delivered_map.values() if r["city_clean"] != stores[r["store_id"]]["city"]))
print("City mismatch order vs rider:", sum(1 for r in delivered_map.values() if r["city_clean"] != riders[r["rider_id"]]["city"]))
print("City mismatch order vs customer:", sum(1 for r in delivered_map.values() if r["city_clean"] != customers[r["customer_id"]]["city"]))

# Check night orders before launch & night-enabled stores
pre_launch_night = sum(1 for r in delivered_map.values() if r["dt_ist"] < LAUNCH_IST and 0 <= r["dt_ist"].hour < 4)
post_launch_night = [r for r in delivered_map.values() if r["dt_ist"] >= LAUNCH_IST and 0 <= r["dt_ist"].hour < 4]
post_launch_night_non_ne = sum(1 for r in post_launch_night if stores[r["store_id"]]["night_enabled"] != "True")
print(f"\nDelivered pre-launch night orders (00-04 IST): {pre_launch_night}")
print(f"Delivered post-launch night orders (00-04 IST): {len(post_launch_night)}")
print(f"Delivered post-launch night orders at non-night-enabled stores: {post_launch_night_non_ne}")
print(f"Post-launch delivered dates: {min(r['dt_ist'].date() for r in delivered_map.values() if r['dt_ist']>=LAUNCH_IST)} .. {max(r['dt_ist'].date() for r in delivered_map.values() if r['dt_ist']>=LAUNCH_IST)}")
print(f"Post-launch night dates: {min(r['dt_ist'].date() for r in post_launch_night)} .. {max(r['dt_ist'].date() for r in post_launch_night)}")
print(f"Unique night dates since launch: {len(set(r['dt_ist'].date() for r in post_launch_night))}")

-- Zippto Night Owl: Executable SQLite Queries for All 12 Business Questions
-- Generated from orders.csv (340,249 raw -> 316,981 delivered)
-- Prerequisite: Run sql/01_cleaning_pipeline.sql first on loaded raw tables
--   (raw_orders, stores, experiment_assignment, cost_rider_by_hour, cost_sheet)
-- Night = 00:00-03:59 IST | Since launch = 2026-09-28 00:00:00 IST

-- Q1: How many delivered orders are there after cleaning (all 16 weeks)?
-- Verified Answer: 316,981 delivered orders
-- Denominator: 340,249 raw order rows (before dedup, test removal, refund separation, cancelled exclusion)
SELECT COUNT(*) AS delivered_orders
FROM cleaned_orders
WHERE status = 'DELIVERED';

-- Q2: What is the net GMV (GMV minus refunds) by city since launch? Rank the cities.
-- Verified Answer: 1. Bengaluru ₹32.12M · 2. Mumbai ₹29.16M · 3. Gurugram ₹17.02M · 4. Hyderabad ₹16.82M
-- Denominator: 173,726 delivered orders since launch (GMV − linked refunds)
SELECT o.city,
       ROUND(SUM(o.gmv - COALESCE(r.refund_amt, 0)), 2) AS net_gmv
FROM delivered_orders o
LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
WHERE o.created_at_ist >= '2026-09-28 00:00:00'
GROUP BY o.city
ORDER BY net_gmv DESC;

-- Q3: What share of orders since launch are night orders (%)?
-- Verified Answer: 16.89% (29,343 of 173,726 orders)
-- Denominator: 173,726 delivered orders since launch
SELECT ROUND(100.0 * SUM(CASE WHEN CAST(strftime('%H', created_at_ist) AS INTEGER) BETWEEN 0 AND 3 THEN 1 ELSE 0 END) / COUNT(*), 2) AS night_share_pct
FROM delivered_orders
WHERE created_at_ist >= '2026-09-28 00:00:00';

-- Q4: What is the average order value (GMV) of night and of day orders since launch?
-- Verified Answer: Night ₹475.08 · Day ₹575.30
-- Denominator: Night: 29,343 orders · Day: 144,383 orders
SELECT CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(AVG(gmv), 2) AS avg_order_value_gmv
FROM delivered_orders
WHERE created_at_ist >= '2026-09-28 00:00:00'
GROUP BY is_night;

-- Q5: What is the on-time % (delivered within promised minutes) for night and day orders since launch?
-- Verified Answer: Night 80.31% · Day 66.58%
-- Denominator: Night: 23,566 / 29,343 · Day: 96,136 / 144,383
SELECT CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(100.0 * AVG(CASE WHEN delivered_minutes <= promised_minutes THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct
FROM delivered_orders
WHERE created_at_ist >= '2026-09-28 00:00:00'
GROUP BY is_night;

-- Q6: What is the contribution margin per order for night and day orders since launch (incl. zero-order store-nights)?
-- Verified Answer: Night ₹-21.52 · Day ₹+97.17
-- Denominator: Night: 29,343 orders (incl. 896 store-nights, 0 empty) · Day: 144,383 orders
WITH band_totals AS (
  SELECT
    is_night,
    CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
    COUNT(*) AS orders,
    SUM(net_revenue - rider_cost - packaging_cost) AS var_cm
  FROM delivered_orders_since_launch
  GROUP BY is_night
),
fixed_night AS (
  SELECT SUM(fixed_store_cost) AS total_fixed_store_cost
  FROM store_nights
)
SELECT
  b.band,
  ROUND((b.var_cm - CASE WHEN b.is_night = 1 THEN f.total_fixed_store_cost ELSE 0.0 END) / b.orders, 2) AS cm_per_order
FROM band_totals b
CROSS JOIN fixed_night f
ORDER BY b.is_night DESC;

-- Q7: Which city has the most negative contribution margin per night order?
-- Verified Answer: Hyderabad (₹-52.14/order)
-- Denominator: 5,061 night orders across 4 night-enabled stores × 56 nights
SELECT
  o.city,
  ROUND((SUM(o.net_revenue - o.rider_cost - o.packaging_cost) - c.night_stores * 56 * cs.night_store_cost_per_store_per_night_inr) / COUNT(*), 2) AS night_cm_per_order
FROM delivered_night_orders o
JOIN city_night_stores c ON c.city = o.city
CROSS JOIN cost_sheet cs
GROUP BY o.city, c.night_stores, cs.night_store_cost_per_store_per_night_inr
ORDER BY night_cm_per_order ASC
LIMIT 1;

-- Q8: What is the night repeat rate (% of customers with 1+ night order who placed 2+)?
-- Verified Answer: 85.72% (7,687 of 8,968 night buyers)
-- Denominator: 8,968 unique customers with ≥1 delivered night order since launch
WITH cn AS (
  SELECT customer_id, COUNT(*) AS n_night
  FROM delivered_orders
  WHERE created_at_ist >= '2026-09-28 00:00:00' AND is_night = 1
  GROUP BY customer_id
)
SELECT ROUND(100.0 * SUM(CASE WHEN n_night >= 2 THEN 1 ELSE 0 END) / COUNT(*), 2) AS repeat_pct
FROM cn;

-- Q9: What is the refund rate (refunded GMV as % of GMV) for night and day orders since launch?
-- Verified Answer: Night 2.72% · Day 1.81%
-- Denominator: Night GMV: ₹13,940,154 · Day GMV: ₹83,063,651
SELECT CASE WHEN o.is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(100.0 * SUM(COALESCE(r.refund_amt, 0)) / SUM(o.gmv), 2) AS refund_rate_pct
FROM delivered_orders o
LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
WHERE o.created_at_ist >= '2026-09-28 00:00:00'
GROUP BY o.is_night;

-- Q10: How many duplicate order rows did you remove?
-- Verified Answer: 3,702 duplicate rows
-- Denominator: 340,249 raw order rows vs 336,547 unique order_ids
SELECT COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_rows_removed
FROM raw_orders;

-- Q11: How many raw rows have timestamps stamped in UTC?
-- Verified Answer: 102,224 raw rows (30.04%)
-- Denominator: 340,249 raw order rows
SELECT COUNT(*) AS utc_raw_rows
FROM raw_orders
WHERE source_system = 'legacy_pos' OR created_at LIKE '%Z';

-- Q12: Experiment: night orders per assigned user in free-delivery vs control since launch, and % lift.
-- Verified Answer: Free Delivery 0.7467 vs Control 0.6501 (+14.85% lift)
-- Denominator: Treatment: 21,098 assigned users · Control: 20,902 assigned users (ITT)
SELECT ea.experiment_group,
       COUNT(DISTINCT ea.customer_id) AS assigned_users,
       COUNT(o.order_id) AS night_orders,
       ROUND(1.0 * COUNT(o.order_id) / COUNT(DISTINCT ea.customer_id), 4) AS night_orders_per_user
FROM experiment_assignment ea
LEFT JOIN delivered_orders o
  ON ea.customer_id = o.customer_id
 AND o.created_at_ist >= '2026-09-28 00:00:00'
 AND o.is_night = 1
GROUP BY ea.experiment_group;


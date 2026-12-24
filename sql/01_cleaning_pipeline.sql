-- Zippto Night Owl: Data Cleaning, Normalization & Analytical Tables (SQLite 3.25+)
-- Prerequisites: Load raw CSV/JSON inputs into tables:
--   raw_orders, stores, experiment_assignment, cost_rider_by_hour, cost_sheet

DROP TABLE IF EXISTS store_nights;
DROP TABLE IF EXISTS delivered_night_orders;
DROP TABLE IF EXISTS delivered_orders_since_launch;
DROP TABLE IF EXISTS delivered_orders;
DROP TABLE IF EXISTS refunds_by_order;
DROP TABLE IF EXISTS cleaned_orders;
DROP TABLE IF EXISTS normalized_orders;
DROP TABLE IF EXISTS city_night_stores;
DROP TABLE IF EXISTS night_enabled_stores;
DROP TABLE IF EXISTS post_launch_dates;

CREATE TABLE normalized_orders AS
SELECT
  order_id,
  customer_id,
  store_id,
  rider_id,
  CASE LOWER(TRIM(city))
    WHEN 'bengaluru' THEN 'Bengaluru'
    WHEN 'bangalore' THEN 'Bengaluru'
    WHEN 'blr'       THEN 'Bengaluru'
    WHEN 'mumbai'    THEN 'Mumbai'
    WHEN 'bombay'    THEN 'Mumbai'
    WHEN 'gurugram'  THEN 'Gurugram'
    WHEN 'gurgaon'   THEN 'Gurugram'
    WHEN 'hyderabad' THEN 'Hyderabad'
    WHEN 'hyd'       THEN 'Hyderabad'
  END AS city,
  CASE
    WHEN source_system = 'legacy_pos' OR created_at LIKE '%Z'
      THEN datetime(REPLACE(created_at, 'Z', ''), '+5 hours', '+30 minutes')
    ELSE created_at
  END AS created_at_ist,
  source_system,
  status,
  CAST(gmv AS REAL) AS gmv,
  CAST(discount AS REAL) AS discount,
  CAST(delivery_fee AS REAL) AS delivery_fee,
  NULLIF(promo_code, '') AS promo_code,
  CAST(promised_minutes AS INTEGER) AS promised_minutes,
  NULLIF(delivered_minutes, '') AS delivered_minutes_raw,
  is_test
FROM raw_orders;

CREATE INDEX idx_norm_order_id ON normalized_orders(order_id);

CREATE TABLE cleaned_orders AS
WITH deduped AS (
  SELECT *,
         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at_ist) AS rn
  FROM normalized_orders
)
SELECT
  order_id, customer_id, store_id, rider_id, city, created_at_ist,
  source_system, status, gmv, discount, delivery_fee, promo_code,
  promised_minutes,
  CAST(delivered_minutes_raw AS REAL) AS delivered_minutes,
  is_test
FROM deduped
WHERE rn = 1 AND is_test = 'False';

CREATE INDEX idx_clean_status ON cleaned_orders(status);
CREATE INDEX idx_clean_order_id ON cleaned_orders(order_id);

CREATE TABLE refunds_by_order AS
SELECT
  CASE WHEN order_id LIKE '%-R' THEN SUBSTR(order_id, 1, LENGTH(order_id) - 2) ELSE order_id END AS base_order_id,
  SUM(ABS(gmv)) AS refund_amt
FROM cleaned_orders
WHERE status = 'REFUNDED'
GROUP BY CASE WHEN order_id LIKE '%-R' THEN SUBSTR(order_id, 1, LENGTH(order_id) - 2) ELSE order_id END;

CREATE INDEX idx_refund_base_oid ON refunds_by_order(base_order_id);

CREATE TABLE post_launch_dates AS
WITH RECURSIVE dates(dt) AS (
  SELECT date('2026-09-28')
  UNION ALL
  SELECT date(dt, '+1 day')
  FROM dates
  WHERE dt < date('2026-11-22')
)
SELECT dt AS order_date FROM dates;

CREATE TABLE night_enabled_stores AS
SELECT store_id, city
FROM stores
WHERE night_enabled = 'True';

CREATE TABLE city_night_stores AS
SELECT city, COUNT(*) AS night_stores
FROM night_enabled_stores
GROUP BY city;

CREATE TABLE delivered_orders AS
SELECT
  o.order_id,
  o.customer_id,
  o.store_id,
  o.rider_id,
  o.city,
  o.created_at_ist,
  SUBSTR(o.created_at_ist, 1, 10) AS order_date,
  CAST(strftime('%H', o.created_at_ist) AS INTEGER) AS order_hour,
  CASE WHEN CAST(strftime('%H', o.created_at_ist) AS INTEGER) BETWEEN 0 AND 3 THEN 1 ELSE 0 END AS is_night,
  CASE WHEN o.created_at_ist >= '2026-09-28 00:00:00' THEN 1 ELSE 0 END AS is_since_launch,
  o.promo_code,
  o.promised_minutes,
  o.delivered_minutes,
  CASE WHEN o.delivered_minutes <= o.promised_minutes THEN 1 ELSE 0 END AS on_time,
  o.gmv,
  COALESCE(r.refund_amt, 0.0) AS refund_gmv,
  o.gmv - COALESCE(r.refund_amt, 0.0) AS net_gmv,
  o.discount,
  o.delivery_fee,
  cs.gross_margin_on_goods * (o.gmv - o.discount) + o.delivery_fee AS net_revenue,
  cs.gross_margin_on_goods * ((o.gmv - COALESCE(r.refund_amt, 0.0)) - o.discount) + o.delivery_fee AS net_revenue_ex_refund,
  rb.rider_cost_per_order AS rider_cost,
  cs.packaging_cost_per_order AS packaging_cost,
  ea.experiment_group AS exp_group
FROM cleaned_orders o
LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
JOIN cost_rider_by_hour rb ON rb.hour = CAST(strftime('%H', o.created_at_ist) AS INTEGER)
CROSS JOIN cost_sheet cs
LEFT JOIN experiment_assignment ea ON o.customer_id = ea.customer_id
WHERE o.status = 'DELIVERED';

CREATE INDEX idx_deliv_launch_night ON delivered_orders(is_since_launch, is_night);
CREATE INDEX idx_deliv_cust ON delivered_orders(customer_id);
CREATE INDEX idx_deliv_city ON delivered_orders(city);

CREATE TABLE delivered_orders_since_launch AS
SELECT * FROM delivered_orders
WHERE is_since_launch = 1;

CREATE TABLE delivered_night_orders AS
SELECT * FROM delivered_orders_since_launch
WHERE is_night = 1;

CREATE INDEX idx_night_store_date ON delivered_night_orders(store_id, order_date);

CREATE TABLE store_nights AS
SELECT
  s.store_id,
  s.city,
  d.order_date,
  COUNT(o.order_id) AS night_orders,
  cs.night_store_cost_per_store_per_night_inr AS fixed_store_cost
FROM night_enabled_stores s
CROSS JOIN post_launch_dates d
CROSS JOIN cost_sheet cs
LEFT JOIN delivered_night_orders o
  ON o.store_id = s.store_id AND o.order_date = d.order_date
GROUP BY s.store_id, s.city, d.order_date, cs.night_store_cost_per_store_per_night_inr;

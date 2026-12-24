-- Zippto Night Owl: Data Cleaning & Normalization Views (SQLite / DuckDB / ANSI)
CREATE VIEW normalized_orders AS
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
  gmv,
  discount,
  delivery_fee,
  promo_code,
  promised_minutes,
  delivered_minutes,
  is_test
FROM raw_orders;

CREATE VIEW cleaned_orders AS
WITH deduped AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at_ist) AS rn
  FROM normalized_orders
)
SELECT * FROM deduped WHERE rn = 1 AND is_test = 'False';

CREATE VIEW refunds_by_order AS
SELECT REPLACE(order_id, '-R', '') AS base_order_id,
       SUM(ABS(gmv)) AS refund_amt
FROM cleaned_orders
WHERE status = 'REFUNDED'
GROUP BY REPLACE(order_id, '-R', '');

CREATE VIEW delivered_orders AS
SELECT o.*,
       COALESCE(r.refund_amt, 0.0) AS refund_gmv,
       o.gmv - COALESCE(r.refund_amt, 0.0) AS net_gmv,
       CASE WHEN CAST(strftime('%H', o.created_at_ist) AS INTEGER) BETWEEN 0 AND 3 THEN 1 ELSE 0 END AS is_night,
       CASE WHEN o.delivered_minutes <= o.promised_minutes THEN 1 ELSE 0 END AS on_time,
       0.22 * (o.gmv - o.discount) + o.delivery_fee AS net_revenue
FROM cleaned_orders o
LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
WHERE o.status = 'DELIVERED';

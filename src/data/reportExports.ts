import type { ZipptoAnalytics } from '../types/analytics';

export function buildAllQueriesSQL(data: ZipptoAnalytics): string {
  const header = `-- =====================================================================
-- ZIPTTO NIGHT OWL — REPRODUCIBLE ANALYTICAL SQL SUITE
-- Dataset: zippto_night_owl_v1.1 (340,249 raw rows -> 316,981 delivered)
-- Night window: 00:00 inclusive to 04:00 exclusive IST (Asia/Kolkata)
-- Since launch: 2026-09-28 00:00:00 IST (Weeks 9–16, 56 nights)
-- =====================================================================

-- STEP 1: Canonical cleaning CTE (city normalization, UTC->IST, dedup, test filter)
WITH normalized AS (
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
  FROM raw_orders
),
deduped AS (
  SELECT *,
         ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY created_at_ist) AS rn
  FROM normalized
),
cleaned_orders AS (
  SELECT * FROM deduped
  WHERE rn = 1 AND is_test = 'False'
),
refunds_by_order AS (
  SELECT
    REPLACE(order_id, '-R', '') AS base_order_id,
    SUM(ABS(gmv)) AS refund_amt
  FROM cleaned_orders
  WHERE status = 'REFUNDED'
  GROUP BY REPLACE(order_id, '-R', '')
),
delivered_orders AS (
  SELECT
    o.*,
    COALESCE(r.refund_amt, 0.0) AS refund_gmv,
    o.gmv - COALESCE(r.refund_amt, 0.0) AS net_gmv,
    CASE WHEN CAST(strftime('%H', o.created_at_ist) AS INTEGER) BETWEEN 0 AND 3 THEN 1 ELSE 0 END AS is_night,
    CASE WHEN o.delivered_minutes <= o.promised_minutes THEN 1 ELSE 0 END AS on_time,
    0.22 * (o.gmv - o.discount) + o.delivery_fee AS net_revenue
  FROM cleaned_orders o
  LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
  WHERE o.status = 'DELIVERED'
);

`;

  const blocks = data.questions_12.map(
    (q) =>
      `-- Q${q.num}: ${q.question}\n-- Verified Answer: ${q.answer}\n${q.sql}\n`
  );
  return header + blocks.join('\n');
}

export function buildCfoMemoMarkdown(data: ZipptoAnalytics): string {
  return `# ZIPTTO NIGHT OWL — Investment Decision Memo

**To:** Chief Financial Officer & Head of Growth  
**From:** Analytics & Data Science  
**Date:** 21 December 2026  
**Period Reviewed:** 28 Sep – 22 Nov 2026 IST (Weeks 9–16, 56 nights; 16-week baseline back to 3 Aug 2026)  
**Population:** 316,981 cleaned delivered orders (173,726 since launch; 29,343 night orders)

---

## 1. Executive Decision: **MODIFY (Do Not Shut Down — Do Not Subsidize)**

Keep Night Owl **live**, but execute three targeted changes immediately:
1. **End the blanket ₹25 free-delivery waiver** for late-night orders.
2. **Consolidate Gurugram and Hyderabad** from 4 night-enabled dark stores each to 2 hub stores per city (saving ₹515,200 per 8 weeks in fixed night store costs).
3. **Focus night growth on Bengaluru and Mumbai**, which are already **margin-positive** at full delivery fee.

Neither extreme view is supported by the data: nights are losing cash today (**−₹631,513** total, **−₹21.52/order**), so the CFO is right about current cash burn—yet **85.72% of night buyers repeat** and full-fee orders already make money in the two dense cities.

---

## 2. Three Strongest Pieces of Numerical Evidence

1. **Fixed store-cost density, not variable economics, drives the loss.** Variable margin per night order (before fixed store cost) is **+₹48.71** (₹113.71 net revenue − ₹58.00 rider − ₹7.00 packaging). Fixed dark-store cost is ₹2,300/store-night (**₹2,060,800** across 896 store-nights; 0 zero-order nights). **Bengaluru (45.0 orders/store-night)** loses just **−₹1.77/order** overall and earns **+₹10.58/order** in the Control arm; **Hyderabad (22.6 orders/store-night)** loses **−₹52.14/order**. Gurugram and Hyderabad are 35% of volume but **83.8% of total night losses**.
2. **Free delivery burned margin and its lift collapsed to zero by Week 16.** Across all 42,000 assigned users (ITT), free delivery lifted night orders by **+14.85%** overall (0.7467 vs 0.6501/user, p < 0.0001), but **cut total contribution margin per assigned user by ₹14.16 (−4.34%, p < 0.0001)**. Weekly lift decayed monotonically: **+36.57% (W9) → +27.19% (W10) → +12.05% (W11) → −0.03% (W16)**.
3. **Habit formation is real within night, but does NOT spill over to daytime.** **85.72%** of night triers (7,687 of 8,968) placed 2+ night orders within 8 weeks. However, randomized free delivery produced **no significant lift in day orders** (+0.95%, p = 0.275), and observational night users actually placed slightly fewer day orders than day-only active users (3.44 vs 3.97; diff-in-diff −0.015 vs +0.238).

---

## 3. Night vs Day Unit Economics (Since Launch, Official Cost Sheet)

| Metric | Night (00:00–04:00 IST) | Day (04:00–24:00 IST) |
|---|---:|---:|
| Delivered Orders | 29,343 (16.89%) | 144,383 (83.11%) |
| Avg Order Value (GMV) | ₹475.08 | ₹575.30 |
| Net Revenue / Order | ₹113.71 | ₹138.99 |
| Rider + Packaging / Order | ₹65.00 (₹58 + ₹7) | ₹41.81 (₹34.81 + ₹7) |
| Night Store Cost / Order | ₹70.23 | ₹0.00 |
| **Contribution Margin / Order** | **−₹21.52** | **+₹97.17** |
| CM / Order (refund-adjusted sensitivity) | −₹24.36 | +₹94.88 |
| On-Time Delivery % | 80.31% | 66.58% |
| Refund Rate (% of GMV) | 2.72% | 1.81% |

---

## 4. City-Level Profitability & Full-Fee Restoration

| City | Night Orders | Orders / Store-Night | Current CM / Order | Control Arm (₹25 Fee) CM / Order | Full-Fee Lower-Bound 8-Wk CM |
|---|---:|---:|---:|---:|---:|
| Bengaluru | 10,070 | 45.0 | −₹1.77 | **+₹10.58** | **+₹115,659** |
| Mumbai | 8,973 | 40.1 | −₹9.41 | **+₹4.31** | **+₹38,228** |
| Gurugram | 5,239 | 23.4 | −₹50.65 | −₹37.14 | −₹194,030 |
| Hyderabad | 5,061 | 22.6 | −₹52.14 | −₹38.24 | −₹197,521 |

---

## 5. Key Risks & Honest Uncertainties

- **Long-term LTV cannot be measured in 8 weeks.** We observe 56 days of order history post-launch; true 6–12 month retention, churn protection, and competitive share defense are unmeasured.
- **Volume elasticity after removing free delivery:** Full-fee restoration in the table above assumes volume stays constant, which is an upper bound. However, Week 16 lift had already decayed to −0.03%, suggesting minimal steady-state volume loss.
- **SLA & Refund Trade-off:** Consolidating Gurugram/Hyderabad from 4 → 2 night hubs increases average rider radius and could worsen on-time % (80.3%) and refund rate (2.72%). Monitor closely during a 4-week pilot.
- **Cost-sheet refund omission:** The brief's net-revenue formula excludes refunded GMV; applying 22% margin loss on refunds lowers night CM/order by an extra ₹2.84 (to −₹24.36).

---

## 6. Recommended Next Steps (Next 4 Weeks)

1. **Week 1:** Revert free-delivery treatment group to the standard ₹25 night fee; track W17–W18 order volume vs W16 baseline.
2. **Week 2:** Pilot 2-hub night consolidation in Gurugram and Hyderabad while protecting Bengaluru/Mumbai's 4-store density.
3. **Week 3:** Introduce a minimum basket threshold (₹400+) or basket-builder prompt for night orders to offset the ₹100 lower AOV (₹475 vs ₹575 day).
4. **Week 4:** Audit late-night refund root causes (2.72% vs 1.81% day) and reassess hub profitability against the 37 orders/store-night full-fee breakeven target.
`;
}

export function build12AnswersMarkdown(data: ZipptoAnalytics): string {
  const lines = [
    '# Zippto Night Owl — The 12 Business Questions & SQL',
    '',
    '| # | Business Question | Final Answer | Interpretation |',
    '|---:|---|---|---|',
  ];
  for (const q of data.questions_12) {
    lines.push(`| ${q.num} | ${q.question} | **${q.answer}** | ${q.interpretation} |`);
  }
  lines.push('', '## Reproducible SQL Queries', '');
  for (const q of data.questions_12) {
    lines.push(`### Q${q.num}. ${q.question}`, `**Answer:** ${q.answer}`, '', '```sql', q.sql, '```', '');
  }
  return lines.join('\n');
}

export function buildExecutiveReportMarkdown(data: ZipptoAnalytics): string {
  return [
    buildCfoMemoMarkdown(data),
    '',
    '---',
    '',
    '## Data Quality & ETL Audit',
    '',
    '| Step | Issue | Records Affected | Cleaning Action | Records Remaining |',
    '|---|---|---:|---|---:|',
    ...data.data_quality.steps.map(
      (s) => `| ${s.step} | ${s.issue} | ${s.records_affected.toLocaleString()} | ${s.action} | ${s.records_remaining.toLocaleString()} |`
    ),
    '',
    '---',
    '',
    build12AnswersMarkdown(data),
  ].join('\n');
}

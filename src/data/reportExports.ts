import type { ZipptoAnalytics } from '../types/analytics';
import { formatINR, formatNum, formatPValue, formatPct, summarize } from '../utils/dataEngine';

export function buildAllQueriesSQL(data: ZipptoAnalytics): string {
  const m = data.meta;
  const header = `-- =====================================================================
-- ZIPTTO NIGHT OWL — COMPLETE EXECUTABLE SQLITE SUITE
-- Dataset: zippto_night_owl_v1.1 (${formatNum(m.raw_rows)} raw rows -> ${formatNum(m.delivered_all_16w)} delivered)
-- Night window: 00:00 inclusive to 04:00 exclusive IST (Asia/Kolkata)
-- Since launch: 2026-09-28 00:00:00 IST (Weeks 9–16, ${m.post_launch_nights} nights)
-- SQLite version: 3.25+ (window functions + recursive CTEs)
-- Prerequisites: Load raw CSV/JSON inputs into tables:
--   raw_orders, stores, experiment_assignment, cost_rider_by_hour, cost_sheet
-- =====================================================================

-- STEP 1: CLEANING, NORMALIZATION & ANALYTICAL TABLES (matches sql/01_cleaning_pipeline.sql)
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

-- STEP 2: ALL 12 BUSINESS QUESTIONS (VERIFIED IN SQLITE)

`;

  const blocks = data.questions_12.map(
    (q) =>
      `-- Q${q.num}: ${q.question}\n-- Verified Answer: ${q.answer}\n-- Denominator: ${q.denominator}\n${q.sql}\n`
  );
  return header + blocks.join('\n');
}

export function buildCfoMemoMarkdown(data: ZipptoAnalytics): string {
  const m = data.meta;
  const nightSharePct = (m.night_orders_since_launch / Math.max(1, m.delivered_since_launch)) * 100;
  const daySharePct = 100 - nightSharePct;
  const pkg = m.cost_sheet.packaging_cost_per_order;
  const storeCostPerSn = m.cost_sheet.night_store_cost_per_store_per_night_inr;
  const refundImpactPo = Math.abs(m.night_cm_per_order - m.night_cm_ex_refund);

  const cityRows = [...data.city_breakeven]
    .sort((a, b) => b.cm_per_order - a.cm_per_order)
    .map((cb) => {
      const postNight = data.cube.filter((r) => r.w >= 9 && r.n === 1 && r.c === cb.city);
      const ctrl = summarize(postNight.filter((r) => r.eg === 'control'));
      const free = summarize(postNight.filter((r) => r.eg === 'free_delivery'));
      const all = summarize(postNight);
      const avgCtrlFee = ctrl.orders > 0 ? ctrl.deliveryFees / ctrl.orders : 25;
      const waived = Math.max(0, free.orders * avgCtrlFee - free.deliveryFees);
      return { ...cb, ctrlCmPo: ctrl.cmPerOrder, fullFeeTotal: all.cm + waived };
    });

  const lossCities = cityRows.filter((c) => c.cm_per_order < -20);
  const totalLoss = data.city_breakeven.reduce((s, c) => s + Math.min(0, c.total_cm), 0);
  const lossCityLoss = lossCities.reduce((s, c) => s + Math.min(0, c.total_cm), 0);
  const lossShare = totalLoss !== 0 ? (lossCityLoss / totalLoss) * 100 : 0;
  const lossVolShare =
    (lossCities.reduce((s, c) => s + c.night_orders, 0) / Math.max(1, m.night_orders_since_launch)) * 100;
  const storesSaved = lossCities.reduce((s, c) => s + Math.max(0, c.night_stores - 2), 0);
  const hubSavings = storesSaved * m.post_launch_nights * storeCostPerSn;

  const expNight = data.experiment.metrics.find((x) => x.key === 'night_orders_per_user')!;
  const expCm = data.experiment.metrics.find((x) => x.key === 'cm_per_user')!;
  const expDay = data.experiment.metrics.find((x) => x.key === 'day_orders_per_user')!;
  const nw = data.experiment.novelty_weekly;
  const nightSeg = data.customers.segments[0];
  const dayOnlySeg = data.customers.segments[1];
  const bestCity = cityRows[0];
  const worstCity = cityRows[cityRows.length - 1];

  return `# ZIPTTO NIGHT OWL — Investment Decision Memo

**To:** Chief Financial Officer & Head of Growth  
**From:** Analytics & Data Science  
**Date:** 21 December 2026  
**Period Reviewed:** 28 Sep – 22 Nov 2026 IST (Weeks 9–16, ${m.post_launch_nights} nights; 16-week baseline back to 3 Aug 2026)  
**Population:** ${formatNum(m.delivered_all_16w)} cleaned delivered orders (${formatNum(m.delivered_since_launch)} since launch; ${formatNum(m.night_orders_since_launch)} night orders)

---

## 1. Executive Decision: **MODIFY (Do Not Shut Down — Do Not Subsidize)**

Keep Night Owl **live**, but execute three targeted changes immediately:
1. **End the blanket ₹25 free-delivery waiver** for late-night orders.
2. **Consolidate ${lossCities.map((c) => c.city).join(' and ')}** from 4 night-enabled dark stores each to 2 hub stores per city (saving ${formatINR(hubSavings, 0)} per 8 weeks in fixed night store costs).
3. **Focus night growth on ${cityRows.filter((c) => c.ctrlCmPo >= 0).map((c) => c.city).join(' and ')}**, which are already **margin-positive** at full delivery fee.

Neither extreme view is supported by the data: nights are losing cash today (**${formatINR(m.night_cm_total, 0, true)}** total, **${formatINR(m.night_cm_per_order, 2, true)}/order**), so the CFO is right about current cash burn—yet **${formatPct(data.customers.night_repeat_rate_pct, 2)} of night buyers repeat** and full-fee orders already make money in the two dense cities.

---

## 2. Three Strongest Pieces of Numerical Evidence

1. **Fixed store-cost density, not variable economics, drives the loss.** Variable margin per night order (before fixed store cost) is **${formatINR(m.night_var_cm_per_order, 2, true)}** (${formatINR(m.night_net_rev_po, 2)} net revenue − ${formatINR(m.night_rider_po, 2)} rider − ${formatINR(pkg, 2)} packaging). Fixed dark-store cost is ${formatINR(storeCostPerSn, 0)}/store-night (**${formatINR(m.fixed_night_store_cost_total, 0)}** across ${m.total_store_nights} store-nights; ${m.zero_order_store_nights} zero-order nights). **${bestCity.city} (${bestCity.avg_orders_per_store_night.toFixed(1)} orders/store-night)** loses just **${formatINR(bestCity.cm_per_order, 2, true)}/order** overall and earns **${formatINR(bestCity.ctrlCmPo, 2, true)}/order** in the Control arm; **${worstCity.city} (${worstCity.avg_orders_per_store_night.toFixed(1)} orders/store-night)** loses **${formatINR(worstCity.cm_per_order, 2, true)}/order**. ${lossCities.map((c) => c.city).join(' and ')} are ${formatPct(lossVolShare, 0)} of volume but **${formatPct(lossShare, 1)} of total night losses**.
2. **Free delivery burned margin and its lift collapsed to zero by Week ${nw[nw.length - 1].week}.** Across all ${formatNum(m.assigned_users_total)} assigned users (ITT), free delivery lifted night orders by **${formatPct(expNight.lift_pct ?? 0, 2, true)}** overall (${expNight.treatment.toFixed(4)} vs ${expNight.control.toFixed(4)}/user, p ${formatPValue(expNight.p_value)}), but **cut total contribution margin per assigned user by ${formatINR(Math.abs(expCm.diff), 2)} (${formatPct(expCm.lift_pct ?? 0, 2, true)}, p ${formatPValue(expCm.p_value)})**. Weekly lift decayed across the 8 weeks: **${nw.map((w) => `${formatPct(w.lift_pct, 2, true)} (W${w.week})`).join(' → ')}**.
3. **Habit formation is real within night, but does NOT spill over to daytime.** **${formatPct(data.customers.night_repeat_rate_pct, 2)}** of night triers (${formatNum(data.customers.night_repeat_buyers)} of ${formatNum(data.customers.night_buyers)}) placed 2+ night orders within 8 weeks. However, randomized free delivery produced **no significant lift in day orders** (${formatPct(expDay.lift_pct ?? 0, 2, true)}, p = ${formatPValue(expDay.p_value)}), and observational night users actually placed slightly fewer day orders than day-only active users (${nightSeg.post_day_orders_per_cust.toFixed(2)} vs ${dayOnlySeg.post_day_orders_per_cust.toFixed(2)}; diff-in-diff ${data.customers.did_day_orders.night_users_change.toFixed(3)} vs +${data.customers.did_day_orders.day_only_change.toFixed(3)}).

---

## 3. Unit Economics Formulas & Night vs Day Comparison

- **Primary formula (official \`cost_sheet.json\`):** \`Net Revenue = 22% × (GMV − discount) + delivery fee\`; \`Contribution Margin = Net Revenue − rider cost − ₹7 packaging − fixed night store cost (incl. zero-order store-nights)\`.
- **Refund-adjusted sensitivity (reported separately):** \`Net Revenue_adj = 22% × (GMV − refunds − discount) + delivery fee\`, deducting 22% gross margin on linked refunded GMV.

| Metric | Night (00:00–04:00 IST) | Day (04:00–24:00 IST) |
|---|---:|---:|
| Delivered Orders | ${formatNum(m.night_orders_since_launch)} (${nightSharePct.toFixed(2)}%) | ${formatNum(m.day_orders_since_launch)} (${daySharePct.toFixed(2)}%) |
| Avg Order Value (GMV) | ${formatINR(m.night_aov, 2)} | ${formatINR(m.day_aov, 2)} |
| Net Revenue / Order | ${formatINR(m.night_net_rev_po, 2)} | ${formatINR(m.day_net_rev_po, 2)} |
| Rider + Packaging / Order | ${formatINR(m.night_rider_po + pkg, 2)} | ${formatINR(m.day_rider_po + pkg, 2)} |
| Night Store Cost / Order | ${formatINR(m.night_store_po, 2)} | ₹0.00 |
| **Contribution Margin / Order (Primary)** | **${formatINR(m.night_cm_per_order, 2, true)}** | **${formatINR(m.day_cm_per_order, 2, true)}** |
| CM / Order (Refund-Adjusted Sensitivity) | ${formatINR(m.night_cm_ex_refund, 2, true)} | ${formatINR(m.day_cm_ex_refund, 2, true)} |
| On-Time Delivery % | ${m.night_on_time_pct.toFixed(2)}% | ${m.day_on_time_pct.toFixed(2)}% |
| Refund Rate (% of GMV) | ${m.night_refund_rate_pct.toFixed(2)}% | ${m.day_refund_rate_pct.toFixed(2)}% |

---

## 4. City-Level Profitability & Full-Fee Restoration

| City | Night Orders | Orders / Store-Night | Current CM / Order | Control Arm (₹25 Fee) CM / Order | Full-Fee Lower-Bound 8-Wk CM |
|---|---:|---:|---:|---:|---:|
${cityRows.map((c) => `| ${c.city} | ${formatNum(c.night_orders)} | ${c.avg_orders_per_store_night.toFixed(1)} | ${formatINR(c.cm_per_order, 2, true)} | **${formatINR(c.ctrlCmPo, 2, true)}** | **${formatINR(c.fullFeeTotal, 0, true)}** |`).join('\n')}

---

## 5. Key Risks & Honest Uncertainties

- **Long-term LTV cannot be measured in 8 weeks.** We observe ${m.post_launch_nights} days of order history post-launch; true 6–12 month retention, churn protection, and competitive share defense are unmeasured.
- **Volume elasticity after removing free delivery:** Full-fee restoration assumes volume stays constant. Week ${nw[nw.length - 1].week} lift had already decayed to ${formatPct(nw[nw.length - 1].lift_pct, 2, true)}, suggesting minimal steady-state volume loss.
- **SLA & Refund Trade-off:** Consolidating ${lossCities.map((c) => c.city).join('/')} from 4 → 2 night hubs increases average rider radius and could worsen on-time % (${m.night_on_time_pct.toFixed(1)}%) and refund rate (${m.night_refund_rate_pct.toFixed(2)}%). Monitor closely during a 4-week pilot.
- **Cost-sheet refund omission:** The brief's net-revenue formula excludes refunded GMV; applying 22% margin loss on refunds lowers night CM/order by an extra ${formatINR(refundImpactPo, 2)} (to ${formatINR(m.night_cm_ex_refund, 2, true)}).

---

## 6. Recommended Next Steps (Next 4 Weeks)

1. **Week 1:** Revert free-delivery treatment group to the standard ₹25 night fee; track W17–W18 order volume vs W${nw[nw.length - 1].week} baseline.
2. **Week 2:** Pilot 2-hub night consolidation in ${lossCities.map((c) => c.city).join(' and ')} while protecting dense cities' 4-store footprint.
3. **Week 3:** Introduce a minimum basket threshold (₹400+) or basket-builder prompt for night orders to offset the ${formatINR(Math.round(m.day_aov - m.night_aov), 0)} lower AOV (${formatINR(m.night_aov, 0)} vs ${formatINR(m.day_aov, 0)} day).
4. **Week 4:** Audit late-night refund root causes (${m.night_refund_rate_pct.toFixed(2)}% vs ${m.day_refund_rate_pct.toFixed(2)}% day) and reassess hub profitability against full-fee breakeven.
`;
}

export function build12AnswersMarkdown(data: ZipptoAnalytics): string {
  const lines = [
    '# Zippto Night Owl — All 12 Business Questions & Executable SQLite SQL',
    '',
    '| # | Business Question | Final Answer | Denominator | Filters |',
    '|---:|---|---|---|---|',
  ];
  for (const q of data.questions_12) {
    lines.push(`| ${q.num} | ${q.question} | **${q.answer}** | ${q.denominator} | ${q.filters_used} |`);
  }
  lines.push('', '## Executable SQLite Queries (run after `sql/01_cleaning_pipeline.sql`)', '');
  for (const q of data.questions_12) {
    lines.push(
      `### Q${q.num}. ${q.question}`,
      `**Answer:** ${q.answer}  `,
      `**Denominator:** ${q.denominator}  `,
      `**Filters:** ${q.filters_used}  `,
      `${q.interpretation}`,
      '',
      '```sql',
      q.sql,
      '```',
      ''
    );
  }
  return lines.join('\n');
}

export function buildExperimentMarkdown(data: ZipptoAnalytics): string {
  const { srm, city_balance, pre_balance, metrics, novelty_weekly, by_city } = data.experiment;
  const fmtMetric = (fmt: 'pct' | 'num3' | 'inr', v: number) =>
    fmt === 'pct' ? `${(v * 100).toFixed(2)}%` : fmt === 'inr' ? formatINR(v, 2) : v.toFixed(4);
  const fmtDiff = (fmt: 'pct' | 'num3' | 'inr', v: number) =>
    fmt === 'pct' ? `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)} pp` : fmt === 'inr' ? formatINR(v, 2, true) : `${v >= 0 ? '+' : ''}${v.toFixed(4)}`;

  return [
    '## Experiment Findings (Free Delivery vs Control — ITT)',
    '',
    `- **Sample Ratio Mismatch (SRM):** Treatment ${formatNum(srm.treatment)} (${srm.treatment_pct}%) vs Control ${formatNum(srm.control)} (${srm.control_pct}%) · χ² = ${srm.chi2}, p = ${srm.p_value} (**${srm.pass ? 'PASS' : 'FAIL'}**)`,
    `- **City Balance:** χ² = ${city_balance.chi2}, p = ${city_balance.p_value} (**${city_balance.pass ? 'PASS' : 'FAIL'}**)`,
    `- **Pre-Experiment Balance (W1–W8):** orders/user diff = ${pre_balance.orders_per_user.diff.toFixed(4)} (p = ${pre_balance.orders_per_user.p_value.toFixed(3)}), GMV/user p = ${pre_balance.gmv_per_user.p_value.toFixed(3)}`,
    '- **Inference method:** Analytical Welch two-sample z/normal SEs for user-level means (`welch_diff_ci`), two-proportion z-test for rates, and user-clustered delta-method ratio SEs for AOV and CM/order.' +
      (data.experiment.bootstrap_check
        ? ` Verified on primary night orders/user with **${formatNum(data.experiment.bootstrap_check.n_boot)} exact resampling-with-replacement bootstrap draws** (seed=${data.experiment.bootstrap_check.seed}): 95% CI [${data.experiment.bootstrap_check.ci_low.toFixed(4)}, ${data.experiment.bootstrap_check.ci_high.toFixed(4)}].`
        : ''),
    '',
    '### Pooled Metrics (Weeks 9–16)',
    '',
    '| Metric | Control | Free Delivery | Abs Diff | Lift % | p-value | Sig (95%) |',
    '|---|---:|---:|---:|---:|---:|---|',
    ...metrics.map(
      (x) =>
        `| ${x.label} | ${fmtMetric(x.fmt, x.control)} | ${fmtMetric(x.fmt, x.treatment)} | ${fmtDiff(x.fmt, x.diff)} | ${x.lift_pct !== null ? formatPct(x.lift_pct, 2, true) : '—'} | ${formatPValue(x.p_value)} | ${x.significant_95 ? (x.diff >= 0 ? 'Sig +' : 'Sig −') : 'Not sig'} |`
    ),
    '',
    '### Weekly Novelty Decay (Night Orders / Assigned User)',
    '',
    '| Week | Control | Free Delivery | Lift % | 95% CI | Day Lift % | CM Δ / User |',
    '|---|---:|---:|---:|---|---:|---:|',
    ...novelty_weekly.map(
      (w) =>
        `| ${w.week_label} | ${w.control_night_per_user.toFixed(4)} | ${w.treatment_night_per_user.toFixed(4)} | ${formatPct(w.lift_pct, 2, true)} | [${w.lift_ci_low.toFixed(1)}%, ${w.lift_ci_high.toFixed(1)}%] | ${formatPct(w.day_lift_pct, 2, true)} | ${formatINR(w.cm_diff, 2, true)} |`
    ),
    '',
    '### City-Level Experiment Lift',
    '',
    '| City | Control | Free Delivery | Lift % (95% CI) | CM Δ / User |',
    '|---|---:|---:|---|---:|',
    ...by_city.map(
      (c) =>
        `| ${c.city} | ${c.ctrl_night_per_user.toFixed(3)} | ${c.trt_night_per_user.toFixed(3)} | ${formatPct(c.lift_pct, 1, true)} [${c.ci_low.toFixed(1)}%, ${c.ci_high.toFixed(1)}%] | ${formatINR(c.cm_diff_per_user, 2, true)} |`
    ),
    '',
    '### Statistical Limitations',
    '- Pooling W9–W16 masks novelty decay from launch to Week 16.',
    '- Shared dark stores and riders mean mild SUTVA interference is possible during surges.',
    '- 56-day post-launch horizon cannot measure 6–12 month LTV or competitive share defense.',
  ].join('\n');
}

export function buildAiJudgmentMarkdown(data: ZipptoAnalytics): string {
  const m = data.meta;
  return [
    '## AI Judgment, Verification Log & Pitfalls Caught',
    '',
    '### Where AI accelerated the work',
    '- Rapid schema profiling across 7 CSV/JSON files, writing the reproducible SQLite pipeline (`sql/01_cleaning_pipeline.sql`) and verification suite, implementing OLS trend + day-of-week linear algebra for forecasting, and building the interactive multi-dimensional React dashboard.',
    '',
    '### Independent verification',
    `- Every headline number was cross-checked via two independent code paths: pure Python ETL assertions and executable SQLite queries run directly against the materialized tables from \`sql/01_cleaning_pipeline.sql\` (${formatNum(m.delivered_all_16w)} delivered orders, exact store-night reconciliation ${formatINR(m.fixed_night_store_cost_total, 0)} theoretical = allocated).`,
    '- The Ask the Data tab is explicitly a **deterministic rule-based assistant** reading precomputed JSON outputs (no external LLM/Gemini API calls).',
    '',
    '### Real pitfalls caught before publishing',
    `1. **Disguised duplicates:** Naive exact-row deduplication only catches ${formatNum(m.exact_raw_dups)} rows, missing ${formatNum(m.disguised_dups)} duplicates masked by city spelling variants or UTC/IST formatting. Normalizing *before* deduplicating by \`order_id\` caught all ${formatNum(m.dup_rows_removed)}.`,
    `2. **Refund timestamps:** Assuming refunds share the parent order's timestamp misclassifies ${formatNum(m.refunds_diff_band)} of ${formatNum(m.refund_rows)} refunds into the wrong night/day band. Linking on \`base_order_id\` fixed Q2 and Q9.`,
    `3. **Trend forecast trap:** Chronological holdout validation showed naive seasonal lag-7 outperformed linear trend extrapolation (MAPE ${data.forecast.validation.naive_mape.toFixed(2)}% vs ${data.forecast.validation.mape.toFixed(2)}%) because the early decline was novelty decay, not perpetual shrinkage.`,
    `4. **Misleading CI helper name & approximation (actual AI/code mistake caught & fixed):** Earlier code named an analytical Welch normal-approximation function \`bootstrap_diff_ci\`, and a first bootstrap rewrite still fell back to \`rng.gauss(...)\` when binomial variance exceeded 25. Both were caught during code audit: renamed the analytical helper to \`welch_diff_ci\` and replaced the fallback with exact seeded resampling with replacement (\`random.Random(42).choices(...)\`, ${data.experiment.bootstrap_check ? `95% CI [${data.experiment.bootstrap_check.ci_low.toFixed(4)}, ${data.experiment.bootstrap_check.ci_high.toFixed(4)}]` : 'verified'}).`,
    `5. **Reference SQL column mismatch (actual AI/code mistake caught & fixed):** Inline SQL snippets in \`AskDataPage.tsx\` referenced a non-existent \`cm\` column on \`delivered_orders\`, and a first patch joined \`store_nights\` with wrong column names (\`fixed_cost\`, \`order_date_ist\`) that would also double-count store-night fixed cost per order. Caught by inspecting \`sql/01_cleaning_pipeline.sql\` and fixed to subtract \`store_nights.fixed_store_cost / sn.night_orders\`.`,
  ].join('\n');
}

export function buildExecutiveReportMarkdown(data: ZipptoAnalytics): string {
  const citySpellingLines = data.data_quality.city_spellings.map(
    (cs) =>
      `- **${cs.canonical}:** ${cs.variants.map((v) => `\`${v.raw}\` (${formatNum(v.count)})`).join(', ')}`
  );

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
      (s) =>
        `| ${s.step} | ${s.issue} | ${s.records_affected.toLocaleString()} | ${s.action} | ${s.records_remaining.toLocaleString()} |`
    ),
    '',
    '### City Spelling Standardization (13 raw variants → 4 canonical names)',
    ...citySpellingLines,
    '',
    '---',
    '',
    buildExperimentMarkdown(data),
    '',
    '---',
    '',
    buildAiJudgmentMarkdown(data),
    '',
    '---',
    '',
    build12AnswersMarkdown(data),
  ].join('\n');
}

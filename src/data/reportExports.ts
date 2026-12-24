import type { ZipptoAnalytics } from '../types/analytics';

import { formatINR, formatNum, formatPValue, formatPct, summarize } from '../utils/dataEngine';

export function buildAllQueriesSQL(data: ZipptoAnalytics): string {
  const m = data.meta;
  const header = `-- =====================================================================
-- ZIPTTO NIGHT OWL — REPRODUCIBLE ANALYTICAL SQL SUITE
-- Dataset: zippto_night_owl_v1.1 (${formatNum(m.raw_rows)} raw rows -> ${formatNum(m.delivered_all_16w)} delivered)
-- Night window: 00:00 inclusive to 04:00 exclusive IST (Asia/Kolkata)
-- Since launch: 2026-09-28 00:00:00 IST (Weeks 9–16, ${m.post_launch_nights} nights)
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

## 3. Night vs Day Unit Economics (Since Launch, Official Cost Sheet)

| Metric | Night (00:00–04:00 IST) | Day (04:00–24:00 IST) |
|---|---:|---:|
| Delivered Orders | ${formatNum(m.night_orders_since_launch)} (${nightSharePct.toFixed(2)}%) | ${formatNum(m.day_orders_since_launch)} (${daySharePct.toFixed(2)}%) |
| Avg Order Value (GMV) | ${formatINR(m.night_aov, 2)} | ${formatINR(m.day_aov, 2)} |
| Net Revenue / Order | ${formatINR(m.night_net_rev_po, 2)} | ${formatINR(m.day_net_rev_po, 2)} |
| Rider + Packaging / Order | ${formatINR(m.night_rider_po + pkg, 2)} | ${formatINR(m.day_rider_po + pkg, 2)} |
| Night Store Cost / Order | ${formatINR(m.night_store_po, 2)} | ₹0.00 |
| **Contribution Margin / Order** | **${formatINR(m.night_cm_per_order, 2, true)}** | **${formatINR(m.day_cm_per_order, 2, true)}** |
| CM / Order (refund-adjusted sensitivity) | ${formatINR(m.night_cm_ex_refund, 2, true)} | ${formatINR(m.day_cm_ex_refund, 2, true)} |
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

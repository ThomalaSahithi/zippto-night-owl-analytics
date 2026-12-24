import { useState, type FormEvent } from 'react';
import { Send, RotateCcw } from 'lucide-react';
import type { CubeRow, FilterState, ZipptoAnalytics } from '../../types/analytics';
import { describeFilters, filterHourlyCube, formatINR, formatNum, formatPct, summarize } from '../../utils/dataEngine';

interface AskDataPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
  filteredRows: CubeRow[];
}

interface QaResponse {
  question: string;
  headline: string;
  explanation: string;
  filtersApplied: string;
  sql: string;
  inScope: boolean;
}

const STARTER_PROMPTS = [
  'Which city loses the most money at night?',
  'Did free delivery improve night ordering?',
  'What happened to the lift over the 8 weeks (novelty)?',
  'Which hour has the best contribution margin?',
  'Are night users also ordering during the day?',
  'What happens if we restore the ₹25 delivery fee?',
  'How many duplicate rows and UTC timestamps were fixed?',
  'What is the customer acquisition cost (CAC) or LTV?',
];

function answerQuestion(
  rawQuery: string,
  data: ZipptoAnalytics,
  filters: FilterState,
  filteredRows: CubeRow[]
): QaResponse {
  const q = rawQuery.toLowerCase();
  const scopeLabel = describeFilters(filters);

  // Out-of-scope honesty guard
  if (/(cac|ltv|lifetime value|acquisition cost|marketing spend|nps|churn|competitor|weather|rain|sku|product|category)/.test(q)) {
    return {
      question: rawQuery,
      headline: 'Not available in dataset',
      explanation:
        'The supplied Zippto Night Owl v1.1 dataset contains order transactions, promos, refunds, delivery times, customer signup dates, store flags, rider hourly costs, and experiment assignment—it does not include marketing spend/CAC, SKU categories, weather, NPS, or >8-week post-launch LTV data. No estimate is fabricated.',
      filtersApplied: scopeLabel,
      sql: '-- Requested metric requires external table not present in zippto_night_owl_v1.1',
      inScope: false,
    };
  }

  // City losing most money at night
  if (/(loses|worst|most negative|least profitable).*city|city.*(loses|worst|negative|money)/.test(q)) {
    const worst = data.city_breakeven[0];
    const second = data.city_breakeven[1];
    const totalNeg = data.city_breakeven.reduce((s, c) => s + Math.min(0, c.total_cm), 0);
    const top2Share = totalNeg !== 0 ? ((Math.min(0, worst.total_cm) + Math.min(0, second.total_cm)) / totalNeg) * 100 : 0;
    const avgBe = ((worst.breakeven_orders_per_store_night ?? 47) + (second.breakeven_orders_per_store_night ?? 47)) / 2;
    const avgDens = (worst.avg_orders_per_store_night + second.avg_orders_per_store_night) / 2;
    return {
      question: rawQuery,
      headline: `${worst.city}: ${formatINR(worst.cm_per_order, 2, true)} / night order`,
      explanation: `${worst.city} has the most negative contribution margin per night order (${formatINR(worst.cm_per_order, 2, true)}, total ${formatINR(worst.total_cm, 0, true)} across ${formatNum(worst.night_orders)} orders), slightly worse per order than ${second.city} (${formatINR(second.cm_per_order, 2, true)}, total ${formatINR(second.total_cm, 0, true)}). Both suffer from low density (~${avgDens.toFixed(0)} orders/store-night vs ~${avgBe.toFixed(0)} breakeven), driving ${top2Share.toFixed(1)}% of total night losses.`,
      filtersApplied: 'Official full-dataset baseline · Since launch (W9–W16) · Night (00–04 IST)',
      sql: data.questions_12[6].sql,
      inScope: true,
    };
  }

  // Novelty decay / weekly trend of experiment
  if (/(novelty|decay|week by week|trend.*lift|lift.*week|week 16|w16)/.test(q)) {
    const nw = data.experiment.novelty_weekly;
    const w9 = nw[0];
    const w16 = nw[nw.length - 1];
    const ctrlVals = nw.map((w) => w.control_night_per_user);
    const ctrlMin = Math.min(...ctrlVals);
    const ctrlMax = Math.max(...ctrlVals);
    return {
      question: rawQuery,
      headline: `Lift decayed from ${formatPct(w9.lift_pct, 2, true)} (W${w9.week}) to ${formatPct(w16.lift_pct, 2, true)} (W${w16.week})`,
      explanation: `Weekly ITT lift of Free Delivery vs Control fell across the ${nw.length} weeks: ${nw.map((w) => `W${w.week} ${formatPct(w.lift_pct, 1, true)}`).join(' → ')} (W${w16.week} 95% CI [${w16.lift_ci_low.toFixed(1)}%, ${w16.lift_ci_high.toFixed(1)}%]). Control stayed steady at ${ctrlMin.toFixed(3)}–${ctrlMax.toFixed(3)} night orders/user.`,
      filtersApplied: `All ${formatNum(data.meta.assigned_users_total)} assigned users (ITT) · Weeks 9–16 · Night (00–04 IST)`,
      sql: `SELECT CAST((julianday(o.order_date) - julianday('2026-08-03')) / 7 AS INTEGER) + 1 AS week_num,\n       ea.experiment_group,\n       COUNT(o.order_id) * 1.0 / COUNT(DISTINCT ea.customer_id) AS night_orders_per_user\nFROM experiment_assignment ea\nLEFT JOIN delivered_night_orders o ON ea.customer_id = o.customer_id\nWHERE o.order_date >= '2026-09-28'\nGROUP BY week_num, ea.experiment_group;`,
      inScope: true,
    };
  }

  // Free delivery / experiment question
  if (/(free delivery|experiment|lift|control|treatment|waiv|a\/b)/.test(q)) {
    const m = data.experiment.metrics.find((x) => x.key === 'night_orders_per_user')!;
    const cm = data.experiment.metrics.find((x) => x.key === 'cm_per_user')!;
    const wLast = data.experiment.novelty_weekly[data.experiment.novelty_weekly.length - 1];
    return {
      question: rawQuery,
      headline: `${formatPct(m.lift_pct ?? 0, 2, true)} night orders lift · ${formatINR(cm.diff, 2, true)} CM / user`,
      explanation: `Pooled over W9–W16 (ITT across ${formatNum(data.meta.assigned_users_total)} users), Free Delivery drove ${m.treatment.toFixed(4)} vs ${m.control.toFixed(4)} night orders/user (${formatPct(m.lift_pct ?? 0, 2, true)}, p ${m.p_value < 0.0001 ? '< 0.0001' : `= ${m.p_value.toFixed(4)}`}). However, it reduced contribution margin per assigned user by ${formatINR(Math.abs(cm.diff), 2)} (${formatPct(cm.lift_pct ?? 0, 2, true)}, p ${cm.p_value < 0.0001 ? '< 0.0001' : `= ${cm.p_value.toFixed(4)}`}) and its weekly lift vanished by Week ${wLast.week} (${formatPct(wLast.lift_pct, 2, true)}).`,
      filtersApplied: `All ${formatNum(data.meta.assigned_users_total)} assigned users (ITT) · Since launch (W9–W16)`,
      sql: data.questions_12[11].sql,
      inScope: true,
    };
  }

  // Restore ₹25 fee scenario
  if (/(restore|25|fee|scenario|profit|stop.*free)/.test(q)) {
    const cityStats = [...data.city_breakeven]
      .sort((a, b) => b.cm_per_order - a.cm_per_order)
      .map((cb) => {
        const postNight = data.cube.filter((r) => r.w >= 9 && r.n === 1 && r.c === cb.city);
        const ctrl = summarize(postNight.filter((r) => r.eg === 'control'));
        const free = summarize(postNight.filter((r) => r.eg === 'free_delivery'));
        const all = summarize(postNight);
        const avgCtrlFee = ctrl.orders > 0 ? ctrl.deliveryFees / ctrl.orders : 25;
        const waived = Math.max(0, free.orders * avgCtrlFee - free.deliveryFees);
        return { city: cb.city, ctrlCmPo: ctrl.cmPerOrder, fullFeeTotal: all.cm + waived };
      });
    const prof = cityStats.filter((c) => c.fullFeeTotal >= 0);
    const loss = cityStats.filter((c) => c.fullFeeTotal < 0);
    const fmtL = (v: number) => `${v >= 0 ? '+' : '−'}₹${(Math.abs(v) / 1e5).toFixed(2)}L`;
    return {
      question: rawQuery,
      headline: prof.map((c) => `${c.city} (${fmtL(c.fullFeeTotal)})`).join(' & ') + ' flip profitable',
      explanation: `In the Control arm (already paying the ₹25 night delivery fee), ${prof.map((c) => `${c.city} earns ${formatINR(c.ctrlCmPo, 2, true)}/order`).join(' and ')}. Restoring ₹25 across all night orders (constant-volume lower bound) flips ${prof.map((c) => `${c.city} to ${formatINR(c.fullFeeTotal, 0, true)}`).join(' and ')} over 8 weeks—while ${loss.map((c) => `${c.city} (${fmtL(c.fullFeeTotal)})`).join(' and ')} still lose cash unless dark stores are consolidated from 4 → 2 per city.`,
      filtersApplied: 'Since launch (W9–W16) · Night (00–04 IST) · Control vs Free Delivery',
      sql: `SELECT d.city, d.exp_group,\n       ROUND(SUM(d.net_revenue - d.rider_cost - d.packaging_cost - CASE WHEN sn.night_orders > 0 THEN sn.fixed_store_cost / sn.night_orders ELSE 0 END) / COUNT(*), 2) AS cm_per_order,\n       ROUND(SUM(d.net_revenue - d.rider_cost - d.packaging_cost - CASE WHEN sn.night_orders > 0 THEN sn.fixed_store_cost / sn.night_orders ELSE 0 END), 2) AS total_cm\nFROM delivered_night_orders d\nLEFT JOIN store_nights sn ON d.store_id = sn.store_id AND d.order_date = sn.order_date\nGROUP BY d.city, d.exp_group;`,
      inScope: true,
    };
  }

  // Best/worst hour CM
  if (/(hour|best.*margin|highest.*margin|profit.*hour)/.test(q)) {
    const scopedHourly = filterHourlyCube(data.hourly_cube, { ...filters, band: 'all' });
    const byHour = Array.from({ length: 24 }, (_, h) => {
      const rows = scopedHourly.filter((r) => r.h === h);
      const o = rows.reduce((s, r) => s + r.o, 0);
      const cm = rows.reduce((s, r) => s + r.cm, 0);
      return { h, o, cmPo: o > 0 ? cm / o : -Infinity };
    }).filter((x) => x.o > 0);
    const hourScope = describeFilters({ ...filters, band: 'all' });
    if (byHour.length === 0) {
      return {
        question: rawQuery,
        headline: 'No orders match the active filter slice',
        explanation: `There are 0 delivered orders in hourly_cube for ${hourScope}. Try switching the period or city/group filter.`,
        filtersApplied: hourScope,
        sql: `-- No rows matched filter scope: ${hourScope}`,
        inScope: false,
      };
    }
    byHour.sort((a, b) => b.cmPo - a.cmPo);
    const best = byHour[0];
    const worst = byHour[byHour.length - 1];
    return {
      question: rawQuery,
      headline: `Best: ${String(best.h).padStart(2, '0')}:00 IST (${formatINR(best.cmPo, 2, true)}/order)`,
      explanation: `Within your active filters (${hourScope}), hour ${String(best.h).padStart(2, '0')}:00 IST earns the highest contribution margin at ${formatINR(best.cmPo, 2, true)}/order (${formatNum(best.o)} orders). The lowest is ${String(worst.h).padStart(2, '0')}:00 IST at ${formatINR(worst.cmPo, 2, true)}/order (${formatNum(worst.o)} orders). Daytime hours (06–21 IST) benefit from ₹34 rider cost and ₹0 night store overhead.`,
      filtersApplied: hourScope,
      sql: `SELECT order_hour,\n       COUNT(*) AS orders,\n       ROUND(AVG(net_revenue - rider_cost - packaging_cost), 2) AS var_cm_per_order\nFROM delivered_orders\nGROUP BY order_hour\nORDER BY var_cm_per_order DESC;\n-- Full night CM in hourly_cube subtracts store_nights.fixed_store_cost / night_orders`,
      inScope: true,
    };
  }

  // Night users ordering during day (bonus habit question)
  if (/(day|habit|spillover|also order|cross|repeat)/.test(q)) {
    const night = data.customers.segments[0];
    const dayOnly = data.customers.segments[1];
    return {
      question: rawQuery,
      headline: `No day spillover: ${night.post_day_orders_per_cust.toFixed(2)} vs ${dayOnly.post_day_orders_per_cust.toFixed(2)} day orders`,
      explanation: `Observationally, Night users (${formatNum(night.customers)} customers) placed ${night.post_day_orders_per_cust.toFixed(2)} post-launch day orders vs ${dayOnly.post_day_orders_per_cust.toFixed(2)} for Day-Only active users (pre-launch baseline: ${night.pre_day_orders_per_cust.toFixed(2)} vs ${dayOnly.pre_day_orders_per_cust.toFixed(2)}). However, night users DO have an ${formatPct(data.customers.night_repeat_rate_pct, 2)} night repeat rate and higher total orders (${night.post_total_orders_per_cust.toFixed(2)} vs ${dayOnly.post_total_orders_per_cust.toFixed(2)}), meaning night orders appear mostly incremental rather than cannibalizing day demand.`,
      filtersApplied: `All ${formatNum(data.meta.assigned_users_total)} customers · Observational pre vs post comparison (non-causal)`,
      sql: `SELECT CASE WHEN night_orders > 0 THEN 'Night Users' ELSE 'Day-Only' END AS seg,\n       AVG(post_day_orders) AS post_day, AVG(pre_day_orders) AS pre_day\nFROM customer_summary\nWHERE post_total_orders > 0\nGROUP BY seg;`,
      inScope: true,
    };
  }

  // Data quality / duplicates / UTC
  if (/(duplicate|utc|clean|raw|test order|refund|quality|timezone|ist)/.test(q)) {
    const m = data.meta;
    return {
      question: rawQuery,
      headline: `${formatNum(m.dup_rows_removed)} duplicates · ${formatNum(m.raw_utc_rows)} UTC rows`,
      explanation: `Starting from ${formatNum(m.raw_rows)} raw rows: converted ${formatNum(m.raw_utc_rows)} UTC (legacy_pos) timestamps to IST (flipping ${formatNum(m.utc_flipped_to_night)} into night & ${formatNum(m.utc_flipped_to_day)} out), standardized ${formatNum(m.raw_city_fixed)} city spellings across 13 variants, removed ${formatNum(m.dup_rows_removed)} duplicate order_ids (${formatNum(m.exact_raw_dups)} exact + ${formatNum(m.disguised_dups)} disguised), removed ${formatNum(m.test_rows_removed)} unique QA test orders, and linked ${formatNum(m.refund_rows)} refund rows 1-to-1 to delivered orders—yielding ${formatNum(m.delivered_all_16w)} delivered orders.`,
      filtersApplied: 'Full 16-week raw ingestion snapshot (orders.csv)',
      sql: `SELECT COUNT(*) AS raw_rows,\n       SUM(CASE WHEN source_system = 'legacy_pos' THEN 1 ELSE 0 END) AS utc_rows,\n       COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_rows\nFROM raw_orders;`,
      inScope: true,
    };
  }

  // Forecast / trend
  if (/(forecast|predict|next 4|future|w17|w20|night.*trend)/.test(q)) {
    const w = data.forecast.weekly.filter((x) => x.is_forecast);
    const actualW = data.forecast.weekly.filter((x) => !x.is_forecast);
    const recentRunRate =
      actualW.length >= 2
        ? Math.round(((actualW[actualW.length - 1].actual ?? 0) + (actualW[actualW.length - 2].actual ?? 0)) / 2)
        : 0;
    const total = w.reduce((s, x) => s + (x.forecast ?? 0), 0);
    return {
      question: rawQuery,
      headline: `~${formatNum(total)} projected night orders over W17–W20`,
      explanation: `Linear trend + day-of-week model projects ${w.map((x) => `${x.week}: ${formatNum(x.forecast ?? 0)}`).join(', ')} (slope ${data.forecast.slope_per_week.toFixed(1)} orders/week). Caveat: naive seasonal lag-7 outperformed trend extrapolation on the 14-day holdout (MAPE ${data.forecast.validation.naive_mape.toFixed(2)}% vs ${data.forecast.validation.mape.toFixed(2)}%), so steady-state demand is likely closer to the flat W15–W16 run-rate (~${formatNum(recentRunRate)}/week).`,
      filtersApplied: `${data.meta.post_launch_nights} daily post-launch nights (28 Sep – 22 Nov 2026 IST)`,
      sql: `-- OLS Trend + Day-of-Week model on daily_night_orders (n = ${data.meta.post_launch_nights})\n-- Chronological holdout: ${data.forecast.validation.train_window} train, ${data.forecast.validation.test_window} test (MAE ${data.forecast.validation.mae.toFixed(1)} vs naive ${data.forecast.validation.naive_mae.toFixed(1)})`,
      inScope: true,
    };
  }

  // Default fallback: summarize active filtered slice truthfully!
  const agg = summarize(filteredRows);
  return {
    question: rawQuery,
    headline: `${formatNum(agg.orders)} orders · ${formatINR(agg.cmPerOrder, 2, true)} CM/order`,
    explanation: `For your currently filtered selection (${scopeLabel}), Zippto delivered ${formatNum(agg.orders)} orders totaling ${formatINR(agg.gmv, 0)} GMV (AOV ${formatINR(agg.aov, 2)}, refund rate ${formatPct(agg.refundRatePct, 2)}, on-time ${formatPct(agg.onTimePct, 2)}), generating ${formatINR(agg.cm, 0, true)} total contribution margin (${formatINR(agg.cmPerOrder, 2, true)}/order). Try one of the curated prompts for city losses, experiment lift, novelty decay, or forecast details.`,
    filtersApplied: scopeLabel,
    sql: `SELECT COUNT(*) AS orders,\n       ROUND(AVG(gmv), 2) AS aov,\n       ROUND(AVG(net_revenue - rider_cost - packaging_cost), 2) AS var_cm_per_order\nFROM delivered_orders\n-- Active UI slice: ${scopeLabel}\n-- Full night CM subtracts store_nights.fixed_store_cost / night_orders`,
    inScope: true,
  };
}

export function AskDataPage({ data, filters, filteredRows }: AskDataPageProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<QaResponse[]>([
    answerQuestion('Which city loses the most money at night?', data, filters, filteredRows),
  ]);

  const ask = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const res = answerQuestion(trimmed, data, filters, filteredRows);
    setHistory((prev) => [res, ...prev]);
    setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-white">Ask the Data (Rule-Based Assistant)</h2>
        <p className="text-xs text-slate-400">
          Deterministic keyword rules reading precomputed Zippto Night Owl JSON outputs (no Gemini or external LLM calls) · Displays active filters and SQLite reference SQL · Never fabricates missing metrics
        </p>
      </div>

      {/* Input form */}
      <form onSubmit={handleSubmit} className="flex gap-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about city losses, free-delivery lift, novelty decay, hours, repeat rates, or forecast..."
          className="flex-1 h-11 px-4 rounded-xl bg-[#0E1629] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <button
          type="submit"
          className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>

      {/* Starter prompts */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => ask(p)}
            className="px-3 py-1.5 rounded-lg bg-[#0E1629] border border-slate-800 hover:border-blue-500/40 hover:bg-slate-800/60 text-xs text-slate-300 hover:text-white transition-colors text-left"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Answer feed */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-xs font-medium text-slate-500">{history.length} verified response{history.length === 1 ? '' : 's'}</div>
          {history.length > 1 && (
            <button
              onClick={() => setHistory([history[0]])}
              className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Clear older
            </button>
          )}
        </div>

        {history.map((item, idx) => (
          <div
            key={`${item.question}-${idx}`}
            className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-3"
          >
            <div className="text-xs text-slate-400">Question: {item.question}</div>
            <div className={`text-lg font-semibold font-mono tabular-nums ${item.inScope ? 'text-emerald-300' : 'text-amber-300'}`}>
              {item.headline}
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{item.explanation}</p>
            <div className="text-[11px] text-slate-500">Scope: {item.filtersApplied}</div>
            <pre className="bg-[#080D1A] border border-slate-800 rounded-lg p-3 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
              {item.sql}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}

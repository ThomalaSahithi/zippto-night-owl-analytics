import { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  Legend,
} from 'recharts';
import type { ExperimentMetric, FilterState, ZipptoAnalytics } from '../../types/analytics';
import { WEEK_LABELS, formatINR, formatNum, formatPValue, formatPct, summarize } from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';

interface ExperimentPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
}

function fmtVal(m: ExperimentMetric, v: number): string {
  if (m.fmt === 'pct') return `${(v * 100).toFixed(2)}%`;
  if (m.fmt === 'inr') return formatINR(v, 2);
  return v.toFixed(4);
}

function fmtDiff(m: ExperimentMetric, v: number): string {
  if (m.fmt === 'pct') return `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)} pp`;
  if (m.fmt === 'inr') return formatINR(v, 2, true);
  return `${v >= 0 ? '+' : ''}${v.toFixed(4)}`;
}

export function ExperimentPage({ data, filters }: ExperimentPageProps) {
  const { srm, city_balance, pre_balance, metrics, novelty_weekly, by_city } = data.experiment;
  const boot = data.experiment.bootstrap_check;

  const isSingleWeek = /^W(9|1[0-6])$/.test(filters.period);
  const selectedWeek = isSingleWeek ? parseInt(filters.period.slice(1), 10) : null;
  const isPreLaunch = filters.period === 'pre_launch';
  const isAll16w = filters.period === 'all_16w';
  const isCityFiltered = filters.city !== 'all';
  const isSingleArm = filters.expGroup !== 'all';
  const isOfficialFullView = !isCityFiltered && !isSingleWeek && !isSingleArm && !isPreLaunch;

  // Assigned user counts for the selected city (exact from city_balance)
  const armCounts = useMemo(() => {
    if (filters.city === 'all') {
      return { nCtrl: srm.control, nTrt: srm.treatment, total: srm.total };
    }
    const row = city_balance.rows.find((r) => r.city === filters.city);
    const nCtrl = row?.control ?? srm.control;
    const nTrt = row?.treatment ?? srm.treatment;
    return { nCtrl, nTrt, total: nCtrl + nTrt };
  }, [filters.city, city_balance.rows, srm]);

  const selectedCityRow = useMemo(
    () => (isCityFiltered ? by_city.find((r) => r.city === filters.city) ?? null : null),
    [isCityFiltered, filters.city, by_city]
  );

  const selectedCityBalance = useMemo(
    () => (isCityFiltered ? city_balance.rows.find((r) => r.city === filters.city) ?? null : null),
    [isCityFiltered, filters.city, city_balance.rows]
  );

  // Weekly series sliced by city (exact from novelty_weekly when all cities, or cube / city_balance when city-filtered)
  const weeklySeries = useMemo(() => {
    if (!isCityFiltered) {
      return novelty_weekly.map((w) => ({
        ...w,
        hasExactCi: true,
        ciBand: [w.lift_ci_low, w.lift_ci_high] as [number, number] | null,
      }));
    }
    const weekNums = novelty_weekly.map((w) => w.week);
    return weekNums.map((wNum) => {
      const ref = novelty_weekly.find((x) => x.week === wNum)!;
      const ctrlRows = data.cube.filter((r) => r.w === wNum && r.c === filters.city && r.eg === 'control');
      const trtRows = data.cube.filter((r) => r.w === wNum && r.c === filters.city && r.eg === 'free_delivery');
      const ctrlNight = ctrlRows.filter((r) => r.n === 1).reduce((s, r) => s + r.o, 0);
      const trtNight = trtRows.filter((r) => r.n === 1).reduce((s, r) => s + r.o, 0);
      const ctrlDay = ctrlRows.filter((r) => r.n === 0).reduce((s, r) => s + r.o, 0);
      const trtDay = trtRows.filter((r) => r.n === 0).reduce((s, r) => s + r.o, 0);
      const ctrlCm = ctrlRows.reduce((s, r) => s + r.cm, 0);
      const trtCm = trtRows.reduce((s, r) => s + r.cm, 0);
      const ctrlNpu = armCounts.nCtrl > 0 ? ctrlNight / armCounts.nCtrl : 0;
      const trtNpu = armCounts.nTrt > 0 ? trtNight / armCounts.nTrt : 0;
      const liftPct = ctrlNpu > 0 ? ((trtNpu - ctrlNpu) / ctrlNpu) * 100 : 0;
      const ctrlDpu = armCounts.nCtrl > 0 ? ctrlDay / armCounts.nCtrl : 0;
      const trtDpu = armCounts.nTrt > 0 ? trtDay / armCounts.nTrt : 0;
      const ctrlCmPu = armCounts.nCtrl > 0 ? ctrlCm / armCounts.nCtrl : 0;
      const trtCmPu = armCounts.nTrt > 0 ? trtCm / armCounts.nTrt : 0;
      return {
        week: wNum,
        week_label: ref.week_label,
        week_since_launch: ref.week_since_launch,
        control_night_per_user: Number(ctrlNpu.toFixed(4)),
        treatment_night_per_user: Number(trtNpu.toFixed(4)),
        lift_pct: Number(liftPct.toFixed(2)),
        lift_ci_low: 0,
        lift_ci_high: 0,
        p_value: NaN,
        control_night_orders: ctrlNight,
        treatment_night_orders: trtNight,
        control_day_per_user: Number(ctrlDpu.toFixed(4)),
        treatment_day_per_user: Number(trtDpu.toFixed(4)),
        day_lift_pct: ctrlDpu > 0 ? Number((((trtDpu - ctrlDpu) / ctrlDpu) * 100).toFixed(2)) : 0,
        control_cm_per_user: Number(ctrlCmPu.toFixed(2)),
        treatment_cm_per_user: Number(trtCmPu.toFixed(2)),
        cm_diff: Number((trtCmPu - ctrlCmPu).toFixed(2)),
        control_night_conv_pct: 0,
        treatment_night_conv_pct: 0,
        hasExactCi: false,
        ciBand: null as [number, number] | null,
      };
    });
  }, [isCityFiltered, novelty_weekly, data.cube, filters.city, armCounts]);

  // Exact descriptive slice aggregates from cube for selected (city, week/post_launch, arm)
  const sliceStats = useMemo(() => {
    const inPeriod = (w: number) => (selectedWeek !== null ? w === selectedWeek : w >= 9);
    const inCity = (c: string) => filters.city === 'all' || c === filters.city;
    const ctrlAll = data.cube.filter((r) => inPeriod(r.w) && inCity(r.c) && r.eg === 'control');
    const trtAll = data.cube.filter((r) => inPeriod(r.w) && inCity(r.c) && r.eg === 'free_delivery');
    const ctrlAgg = summarize(ctrlAll);
    const trtAgg = summarize(trtAll);
    const ctrlNight = summarize(ctrlAll.filter((r) => r.n === 1));
    const trtNight = summarize(trtAll.filter((r) => r.n === 1));
    const ctrlDay = summarize(ctrlAll.filter((r) => r.n === 0));
    const trtDay = summarize(trtAll.filter((r) => r.n === 0));
    const ctrlNpu = armCounts.nCtrl > 0 ? ctrlNight.orders / armCounts.nCtrl : 0;
    const trtNpu = armCounts.nTrt > 0 ? trtNight.orders / armCounts.nTrt : 0;
    const ctrlCmPu = armCounts.nCtrl > 0 ? ctrlAgg.cm / armCounts.nCtrl : 0;
    const trtCmPu = armCounts.nTrt > 0 ? trtAgg.cm / armCounts.nTrt : 0;
    return {
      ctrlAgg,
      trtAgg,
      ctrlNight,
      trtNight,
      ctrlDay,
      trtDay,
      ctrlNpu,
      trtNpu,
      nightLiftPct: ctrlNpu > 0 ? ((trtNpu - ctrlNpu) / ctrlNpu) * 100 : 0,
      ctrlCmPu,
      trtCmPu,
      cmDiffPu: trtCmPu - ctrlCmPu,
    };
  }, [data.cube, filters.city, selectedWeek, armCounts]);

  const primaryNight = metrics.find((m) => m.key === 'night_orders_per_user')!;
  const totalCmUser = metrics.find((m) => m.key === 'cm_per_user')!;
  const nightConv = metrics.find((m) => m.key === 'night_conversion')!;
  const week9 = weeklySeries[0];
  const week16 = weeklySeries[weeklySeries.length - 1];
  const selectedWeekRow = selectedWeek !== null ? weeklySeries.find((w) => w.week === selectedWeek) ?? null : null;

  const liftChartData = metrics
    .filter((m) => m.lift_pct !== null && Math.abs(m.lift_pct) < 200)
    .map((m) => ({
      name: m.label.replace(' (cluster-robust ₹)', '').replace(' (₹)', '').replace(' (%)', '').replace(' / Assigned User', '/user'),
      lift: Number((m.lift_pct ?? 0).toFixed(2)),
      ciLow: Number((m.lift_ci_low ?? 0).toFixed(2)),
      ciHigh: Number((m.lift_ci_high ?? 0).toFixed(2)),
      sig: m.significant_95,
      key: m.key,
    }));

  // Compute dynamic Y-domain for orders/user chart so city or single-arm curves fill nicely
  const npuVals = weeklySeries.flatMap((w) => {
    if (filters.expGroup === 'free_delivery') return [w.treatment_night_per_user];
    if (filters.expGroup === 'control') return [w.control_night_per_user];
    return [w.treatment_night_per_user, w.control_night_per_user];
  });
  const npuMin = Math.max(0, Math.floor((Math.min(...npuVals) - 0.01) * 100) / 100);
  const npuMax = Math.ceil((Math.max(...npuVals) + 0.01) * 100) / 100;

  const liftVals = weeklySeries.flatMap((w) => (w.hasExactCi ? [w.lift_ci_low, w.lift_ci_high] : [w.lift_pct]));
  const liftMin = Math.floor(Math.min(-10, ...liftVals) / 5) * 5;
  const liftMax = Math.ceil(Math.max(40, ...liftVals) / 5) * 5;

  const scopeLabel = [
    filters.city === 'all' ? 'All 4 cities' : filters.city,
    isPreLaunch ? 'Pre-launch (W1–W8)' : selectedWeek !== null ? (WEEK_LABELS[selectedWeek] ?? `W${selectedWeek}`) : 'Experiment window (W9–W16)',
    filters.expGroup === 'all' ? 'Both arms (ITT)' : filters.expGroup === 'free_delivery' ? 'Free Delivery arm only' : 'Control arm only',
  ].join(' · ');

  const armOnly = filters.expGroup === 'free_delivery'
    ? { label: 'Free Delivery (₹0 fee)', users: armCounts.nTrt, agg: sliceStats.trtAgg, night: sliceStats.trtNight, day: sliceStats.trtDay, npu: sliceStats.trtNpu, cmPu: sliceStats.trtCmPu }
    : { label: 'Control (₹25 night fee)', users: armCounts.nCtrl, agg: sliceStats.ctrlAgg, night: sliceStats.ctrlNight, day: sliceStats.ctrlDay, npu: sliceStats.ctrlNpu, cmPu: sliceStats.ctrlCmPu };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Free Delivery Experiment Readout (Intention-to-Treat)</h2>
        <p className="text-xs text-slate-400">
          Unit of randomization: customer_id ({formatNum(armCounts.total)} eligible users in scope) · Treatment: ₹0 night delivery fee vs Control: ₹25 · Welch ITT + delta-method cluster-robust SEs
          {isOfficialFullView && boot ? ` · Exact bootstrap check (${formatNum(boot.n_boot)} resamples, seed=${boot.seed}): 95% CI [${boot.ci_low.toFixed(4)}, ${boot.ci_high.toFixed(4)}]` : ''}
        </p>
      </div>

      {/* Active filter / statistical caveat banner */}
      {(!isOfficialFullView || isAll16w) && (
        <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-4 py-3 text-xs text-blue-100 leading-relaxed space-y-1">
          <div className="font-semibold text-white">Active Scope: {scopeLabel}</div>
          {isPreLaunch && (
            <p className="text-slate-300">
              The free-delivery experiment began on <span className="font-medium text-white">28 Sep 2026 (W9)</span>. Pre-launch weeks (W1–W8) have zero night orders; the randomization balance cards below verify that treatment and control behaved identically prior to launch.
            </p>
          )}
          {isAll16w && !isPreLaunch && (
            <p className="text-slate-300">
              Experiment ran only during <span className="font-medium text-white">W9–W16 (28 Sep – 22 Nov 2026 IST)</span>. Experiment metrics below reflect the 8-week post-launch window; pre-launch W1–W8 balance is shown separately.
            </p>
          )}
          {!isPreLaunch && isSingleArm && (
            <p className="text-slate-300">
              <span className="font-medium text-amber-300">Single-arm descriptive view:</span> Causal lift, 95% confidence intervals, and p-values require comparing <span className="text-white">both</span> randomized arms (Free Delivery vs Control). Showing exact descriptive metrics for the <span className="text-white">{armOnly.label}</span> arm only.
            </p>
          )}
          {!isPreLaunch && !isSingleArm && isCityFiltered && selectedWeek !== null && (
            <p className="text-slate-300">
              <span className="font-medium text-amber-300">Descriptive city × week slice:</span> Exact orders/user, raw % difference, and CM/user difference are computed from the verified aggregate cube and city assignment counts. Per-city × per-week 95% CIs and p-values require raw user-level variance and are intentionally omitted rather than approximated.
            </p>
          )}
          {!isPreLaunch && !isSingleArm && isCityFiltered && selectedWeek === null && (
            <p className="text-slate-300">
              Headline city KPIs show the <span className="font-medium text-white">exact precomputed per-city ITT lift, 95% CI, p-value, and CM Δ/user</span>. The weekly chart shows exact per-city orders/user and descriptive lift (without fabricated weekly city CIs); the 15-metric reference table below remains the official all-4-cities readout.
            </p>
          )}
          {!isPreLaunch && !isSingleArm && !isCityFiltered && selectedWeek !== null && (
            <p className="text-slate-300">
              Showing exact precomputed ITT results for <span className="font-medium text-white">{selectedWeekRow?.week_label}</span> from <span className="font-mono">novelty_weekly</span> (highlighted on the weekly charts). The full 15-metric table remains the 8-week pooled reference readout.
            </p>
          )}
        </div>
      )}

      {/* Headline KPIs — adapt cleanly to active scope */}
      {isSingleArm && !isPreLaunch ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label={`${armOnly.label} Users`}
            value={formatNum(armOnly.users)}
            subtext={`${filters.city === 'all' ? 'All 4 cities' : filters.city} assigned cohort`}
            tone="accent"
          />
          <KpiCard
            label="Night Orders / User"
            value={armOnly.npu.toFixed(4)}
            subtext={`${formatNum(armOnly.night.orders)} night orders delivered`}
          />
          <KpiCard
            label="Total CM / Assigned User"
            value={formatINR(armOnly.cmPu, 2, true)}
            subtext={`Total CM ${formatINR(armOnly.agg.cm, 0, true)} (day + night)`}
            tone={armOnly.cmPu >= 0 ? 'positive' : 'negative'}
          />
          <KpiCard
            label="Night AOV · On-Time %"
            value={formatINR(armOnly.night.aov, 2)}
            subtext={`On-time ${formatPct(armOnly.night.onTimePct, 1)} · Refund ${formatPct(armOnly.night.refundRatePct, 2)}`}
          />
        </div>
      ) : selectedCityRow && selectedWeek === null && !isPreLaunch ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label={`${selectedCityRow.city} Night Lift (8 Wks)`}
            value={formatPct(selectedCityRow.lift_pct, 2, true)}
            subtext={`${selectedCityRow.trt_night_per_user.toFixed(4)} vs ${selectedCityRow.ctrl_night_per_user.toFixed(4)}/user · p ${formatPValue(selectedCityRow.p_value)}`}
            tone="accent"
          />
          <KpiCard
            label="95% CI (Lift %)"
            value={`[${selectedCityRow.ci_low.toFixed(1)}%, ${selectedCityRow.ci_high.toFixed(1)}%]`}
            subtext={`Exact precomputed Welch ITT (${formatNum(selectedCityRow.n_treatment)} vs ${formatNum(selectedCityRow.n_control)})`}
          />
          <KpiCard
            label={`${selectedCityRow.city} CM Δ / User`}
            value={formatINR(selectedCityRow.cm_diff_per_user, 2, true)}
            subtext="Total day + night CM impact per user"
            tone={selectedCityRow.cm_diff_per_user >= 0 ? 'positive' : 'negative'}
          />
          <KpiCard
            label="W16 Descriptive Lift"
            value={formatPct(week16.lift_pct, 2, true)}
            subtext={`From ${formatPct(week9.lift_pct, 1, true)} in W9 (no city-week CI)`}
            tone="warning"
          />
        </div>
      ) : selectedWeekRow && !isCityFiltered && !isPreLaunch ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label={`Night Orders Lift (${selectedWeekRow.week_label})`}
            value={formatPct(selectedWeekRow.lift_pct, 2, true)}
            subtext={`${selectedWeekRow.treatment_night_per_user.toFixed(4)} vs ${selectedWeekRow.control_night_per_user.toFixed(4)}/user · p ${formatPValue(selectedWeekRow.p_value)}`}
            tone={selectedWeekRow.lift_pct >= 5 ? 'accent' : 'warning'}
          />
          <KpiCard
            label="95% CI (Week Lift %)"
            value={`[${selectedWeekRow.lift_ci_low.toFixed(1)}%, ${selectedWeekRow.lift_ci_high.toFixed(1)}%]`}
            subtext={`${formatNum(selectedWeekRow.treatment_night_orders)} vs ${formatNum(selectedWeekRow.control_night_orders)} night orders`}
          />
          <KpiCard
            label="CM Δ / Assigned User"
            value={formatINR(selectedWeekRow.cm_diff, 2, true)}
            subtext={`Day lift ${formatPct(selectedWeekRow.day_lift_pct, 2, true)}`}
            tone={selectedWeekRow.cm_diff >= 0 ? 'positive' : 'negative'}
          />
          <KpiCard
            label="Night Conversion (Week)"
            value={`${selectedWeekRow.treatment_night_conv_pct.toFixed(2)}% vs ${selectedWeekRow.control_night_conv_pct.toFixed(2)}%`}
            subtext="Treatment vs Control % ordering at night"
          />
        </div>
      ) : isCityFiltered && selectedWeek !== null && !isPreLaunch ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label={`Raw Diff (${filters.city} · W${selectedWeek})`}
            value={formatPct(sliceStats.nightLiftPct, 2, true)}
            subtext="Descriptive only (no CI/p-value)"
            tone="warning"
          />
          <KpiCard
            label="Night Orders / User"
            value={`${sliceStats.trtNpu.toFixed(4)} vs ${sliceStats.ctrlNpu.toFixed(4)}`}
            subtext={`${formatNum(sliceStats.trtNight.orders)} vs ${formatNum(sliceStats.ctrlNight.orders)} orders`}
          />
          <KpiCard
            label="CM Δ / Assigned User"
            value={formatINR(sliceStats.cmDiffPu, 2, true)}
            subtext={`${formatINR(sliceStats.trtCmPu, 2)} vs ${formatINR(sliceStats.ctrlCmPu, 2)}`}
            tone={sliceStats.cmDiffPu >= 0 ? 'positive' : 'negative'}
          />
          <KpiCard
            label="Assigned Users (City)"
            value={formatNum(armCounts.total)}
            subtext={`${formatNum(armCounts.nTrt)} Trt vs ${formatNum(armCounts.nCtrl)} Ctrl`}
            tone="accent"
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label="Night Orders Lift (All 8 Wks)"
            value={formatPct(primaryNight.lift_pct ?? 0, 2, true)}
            subtext={`${primaryNight.treatment.toFixed(4)} vs ${primaryNight.control.toFixed(4)}/user · p ${formatPValue(primaryNight.p_value)}`}
            tone="accent"
          />
          <KpiCard
            label="Week 16 Lift (Steady State)"
            value={formatPct(week16.lift_pct, 2, true)}
            subtext={`95% CI [${week16.lift_ci_low}%, ${week16.lift_ci_high}%] · Decayed to zero`}
            tone="warning"
          />
          <KpiCard
            label="CM / Assigned User Impact"
            value={formatINR(totalCmUser.diff, 2, true)}
            subtext={`${formatPct(totalCmUser.lift_pct ?? 0, 2, true)} · p ${formatPValue(totalCmUser.p_value)} (significant loss)`}
            tone="negative"
          />
          <KpiCard
            label="Night Conversion Rate"
            value={`${(nightConv.treatment * 100).toFixed(2)}% vs ${(nightConv.control * 100).toFixed(2)}%`}
            subtext={`${nightConv.diff >= 0 ? '+' : ''}${(nightConv.diff * 100).toFixed(2)} pp · p = ${formatPValue(nightConv.p_value)} (${nightConv.significant_95 ? 'sig' : 'not sig'})`}
          />
        </div>
      )}

      {/* Novelty Effect Chart + Weekly Orders/User */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                {isSingleArm
                  ? `Weekly Night Orders (${armOnly.label})`
                  : isCityFiltered
                    ? `Weekly Descriptive Night Orders Lift (%) — ${filters.city}`
                    : 'Weekly Novelty Decay: Free Delivery Lift (%) with 95% CI'}
              </h3>
              <p className="text-xs text-slate-400">
                {isSingleArm
                  ? 'Single arm selected — compare both arms to display lift % and confidence intervals'
                  : isCityFiltered
                    ? `Descriptive lift (Trt − Ctrl) / Ctrl fell from ${formatPct(week9.lift_pct, 1, true)} (W9) to ${formatPct(week16.lift_pct, 2, true)} (W16); weekly city CIs not precomputed`
                    : `Lift fell from ${formatPct(week9.lift_pct, 1, true)} at launch (W${week9.week}) to ${formatPct(week16.lift_pct, 2, true)} by Week ${week16.week}`}
              </p>
            </div>
            {!isSingleArm && (
              <span className="text-xs text-rose-400 font-medium">
                {selectedWeekRow ? `W${selectedWeekRow.week}: ${formatPct(selectedWeekRow.lift_pct, 2, true)}` : `W${week16.week}: ${formatPct(week16.lift_pct, 2, true)}`}
              </span>
            )}
          </div>
          <div className="h-[295px] w-full">
            {isSingleArm ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklySeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="week_label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip content={<ChartTooltip formatter={(val) => `${formatNum(val)} night orders`} />} />
                  <Bar
                    dataKey={filters.expGroup === 'free_delivery' ? 'treatment_night_orders' : 'control_night_orders'}
                    name={`${armOnly.label} Night Orders`}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={44}
                  >
                    {weeklySeries.map((entry) => (
                      <Cell
                        key={entry.week}
                        fill={
                          selectedWeek !== null && entry.week !== selectedWeek
                            ? '#334155'
                            : filters.expGroup === 'free_delivery'
                              ? '#8B5CF6'
                              : '#60A5FA'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weeklySeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis dataKey="week_label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} domain={[liftMin, liftMax]} />
                  <ReferenceLine y={0} stroke="#F43F5E" strokeDasharray="4 4" />
                  {selectedWeekRow && (
                    <ReferenceLine x={selectedWeekRow.week_label} stroke="#F59E0B" strokeDasharray="3 3" />
                  )}
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload as typeof weeklySeries[number];
                      return (
                        <div className="bg-[#0B1224] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs shadow-xl space-y-1">
                          <div className="font-semibold text-white border-b border-slate-800 pb-1">{label}</div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Treatment / user</span>
                            <span className="font-mono text-blue-300">{row.treatment_night_per_user.toFixed(4)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Control / user</span>
                            <span className="font-mono text-slate-200">{row.control_night_per_user.toFixed(4)}</span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">{row.hasExactCi ? 'Lift (95% CI)' : 'Descriptive Lift'}</span>
                            <span className={`font-mono font-semibold ${row.lift_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {row.lift_pct > 0 ? '+' : ''}{row.lift_pct.toFixed(2)}%
                              {row.hasExactCi ? ` [${row.lift_ci_low.toFixed(1)}, ${row.lift_ci_high.toFixed(1)}]` : ''}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">CM diff / user</span>
                            <span className="font-mono text-rose-400">{formatINR(row.cm_diff, 2, true)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  {!isCityFiltered && (
                    <Area type="monotone" dataKey="ciBand" fill="#3B82F6" fillOpacity={0.14} stroke="none" name="95% CI" />
                  )}
                  <Line type="monotone" dataKey="lift_pct" name="Night Orders Lift (%)" stroke="#60A5FA" strokeWidth={2.5} dot={{ r: 4, fill: '#3B82F6' }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">
              Night Orders / User by Week {isCityFiltered ? `— ${filters.city}` : ''}
            </h3>
            <p className="text-xs text-slate-400">
              {isSingleArm
                ? `Showing ${armOnly.label} arm (${formatNum(armOnly.users)} users)`
                : 'Treatment converged toward Control over the 8-week trial'}
            </p>
          </div>
          <div className="h-[295px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="week_label" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[npuMin, npuMax]} />
                {selectedWeekRow && (
                  <ReferenceLine x={selectedWeekRow.week_label} stroke="#F59E0B" strokeDasharray="3 3" />
                )}
                <Tooltip content={<ChartTooltip formatter={(val) => val.toFixed(4)} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                {(filters.expGroup === 'all' || filters.expGroup === 'free_delivery') && (
                  <Line type="monotone" dataKey="treatment_night_per_user" name="Free Delivery" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3.5 }} />
                )}
                {(filters.expGroup === 'all' || filters.expGroup === 'control') && (
                  <Line type="monotone" dataKey="control_night_per_user" name="Control (₹25)" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Randomization Integrity Checks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">
              {isCityFiltered ? `${filters.city} Assignment Split` : 'Sample Ratio Mismatch (SRM)'}
            </h3>
            <span className="text-xs font-semibold text-emerald-400">PASS</span>
          </div>
          <div className="font-mono tabular-nums text-lg font-semibold text-white">
            {selectedCityBalance
              ? `${formatNum(selectedCityBalance.treatment)} vs ${formatNum(selectedCityBalance.control)}`
              : `${formatNum(srm.treatment)} vs ${formatNum(srm.control)}`}
          </div>
          <p className="text-xs text-slate-400">
            {selectedCityBalance
              ? `${selectedCityBalance.treatment_share_pct}% treatment / ${selectedCityBalance.control_share_pct}% control (global χ² = ${srm.chi2}, p = ${srm.p_value})`
              : `${srm.treatment_pct}% treatment / ${srm.control_pct}% control · χ² = ${srm.chi2}, p = ${srm.p_value} (no SRM detected)`}
          </p>
        </div>

        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">Pre-Experiment Balance (W1–W8, All Cities)</h3>
            <span className="text-xs font-semibold text-emerald-400">PASS</span>
          </div>
          <div className="font-mono tabular-nums text-lg font-semibold text-white">
            {pre_balance.orders_per_user.treatment.toFixed(4)} vs {pre_balance.orders_per_user.control.toFixed(4)}
          </div>
          <p className="text-xs text-slate-400">
            Pre-launch orders/user: diff {pre_balance.orders_per_user.diff.toFixed(4)} (p = {pre_balance.orders_per_user.p_value.toFixed(3)}) · GMV p = {pre_balance.gmv_per_user.p_value.toFixed(3)}
          </p>
        </div>

        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">City Allocation Balance (All Cities)</h3>
            <span className="text-xs font-semibold text-emerald-400">PASS</span>
          </div>
          <div className="font-mono tabular-nums text-lg font-semibold text-white">
            χ² = {city_balance.chi2} (p = {city_balance.p_value})
          </div>
          <p className="text-xs text-slate-400">
            {city_balance.rows.map((r) => `${r.city.slice(0, 3)} ${r.treatment_share_pct}%`).join(' · ')}
          </p>
        </div>
      </div>

      {/* Relative Lift Bar Chart + City Lift Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">
              Relative Treatment Lift (%) Across Key Metrics
              {!isOfficialFullView && <span className="text-xs font-normal text-slate-400 ml-2">(All-4-cities, W9–W16 baseline)</span>}
            </h3>
            <p className="text-xs text-slate-400">Emerald/blue = statistically significant positive · Rose = significant loss · Slate = p ≥ 0.05</p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={liftChartData} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis type="number" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" stroke="#94A3B8" fontSize={11} width={155} tickLine={false} axisLine={false} />
                <ReferenceLine x={0} stroke="#64748B" />
                <Tooltip content={<ChartTooltip formatter={(val) => `${val > 0 ? '+' : ''}${val.toFixed(2)}%`} />} />
                <Bar dataKey="lift" name="Relative Lift %" radius={[3, 3, 3, 3]} barSize={16}>
                  {liftChartData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={!entry.sig ? '#475569' : entry.lift >= 0 ? '#3B82F6' : '#F43F5E'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Experiment Lift by City (W9–W16 ITT)</h3>
            <p className="text-xs text-slate-400">Night orders/user lift &amp; total CM impact per assigned user</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 text-left font-medium">City</th>
                  <th className="py-2 text-right font-medium">Ctrl</th>
                  <th className="py-2 text-right font-medium">Trt</th>
                  <th className="py-2 text-right font-medium">Lift %</th>
                  <th className="py-2 text-right font-medium">CM Δ / User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {by_city.map((r) => {
                  const isActiveCity = filters.city === r.city;
                  return (
                    <tr
                      key={r.city}
                      className={isActiveCity ? 'bg-blue-500/15' : filters.city !== 'all' ? 'opacity-50 hover:opacity-100' : 'hover:bg-slate-800/30'}
                    >
                      <td className="py-3 font-medium text-white">
                        {r.city}
                        {isActiveCity && <span className="ml-1.5 text-[10px] text-blue-300">(selected)</span>}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-300">{r.ctrl_night_per_user.toFixed(3)}</td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-200">{r.trt_night_per_user.toFixed(3)}</td>
                      <td className="py-3 text-right font-mono tabular-nums text-blue-300">
                        +{r.lift_pct.toFixed(1)}%
                        <div className="text-[10px] text-slate-500">[{r.ci_low.toFixed(1)}, {r.ci_high.toFixed(1)}]</div>
                      </td>
                      <td className={`py-3 text-right font-mono tabular-nums font-medium ${r.cm_diff_per_user >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatINR(r.cm_diff_per_user, 2, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 mt-4 leading-relaxed">
            Every city experienced significant night-order lift during the 8-week trial, and every city saw negative contribution margin per assigned user from the waived ₹25 fee.
          </p>
        </div>
      </div>

      {/* Full 15-Metric Statistical Table */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">
            Complete Experiment Metrics Table (Control vs Free Delivery)
            {!isOfficialFullView && <span className="text-xs font-normal text-slate-400 ml-2">— Official All-4-Cities, W9–W16 Reference</span>}
          </h3>
          <p className="text-xs text-slate-400">
            Assigned users: Control n={formatNum(srm.control)}, Treatment n={formatNum(srm.treatment)} · User-clustered standard errors for all ratio metrics (AOV, CM/order)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-2 text-left font-medium">Metric</th>
                <th className="py-2.5 px-2 text-right font-medium">Control</th>
                <th className="py-2.5 px-2 text-right font-medium">Free Delivery</th>
                <th className="py-2.5 px-2 text-right font-medium">Abs Diff</th>
                <th className="py-2.5 px-2 text-right font-medium">Lift %</th>
                <th className="py-2.5 px-2 text-right font-medium">95% CI (Abs)</th>
                <th className="py-2.5 px-2 text-right font-medium">p-value</th>
                <th className="py-2.5 px-2 text-left font-medium">Sig (95%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {metrics.map((m) => (
                <tr key={m.key} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-2 font-medium text-white whitespace-nowrap">{m.label}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{fmtVal(m, m.control)}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-100">{fmtVal(m, m.treatment)}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-200">{fmtDiff(m, m.diff)}</td>
                  <td className={`py-2.5 px-2 text-right font-mono tabular-nums font-medium ${!m.significant_95 ? 'text-slate-400' : (m.lift_pct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {m.lift_pct !== null ? formatPct(m.lift_pct, 2, true) : '—'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    [{fmtDiff(m, m.ci_low)}, {fmtDiff(m, m.ci_high)}]
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{formatPValue(m.p_value)}</td>
                  <td className="py-2.5 px-2 text-xs font-medium whitespace-nowrap">
                    {m.significant_95 ? (
                      <span className={m.diff >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {m.diff >= 0 ? 'Sig +' : 'Sig −'}
                      </span>
                    ) : (
                      <span className="text-slate-500">Not sig</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Honest Limitations */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-2">Statistical Limitations &amp; Threats to Validity</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300 leading-relaxed">
          <div>
            <div className="font-medium text-white mb-1">Novelty vs long-run equilibrium</div>
            Pooling W{novelty_weekly[0].week}–W{novelty_weekly[novelty_weekly.length - 1].week} masks the rapid decay from {formatPct(novelty_weekly[0].lift_pct, 1, true)} to {formatPct(novelty_weekly[novelty_weekly.length - 1].lift_pct, 2, true)}. Using the 8-week average ({formatPct(primaryNight.lift_pct ?? 0, 2, true)}) to justify an ongoing subsidy would materially overstate steady-state impact.
            {boot ? ` Verified with ${formatNum(boot.n_boot)} exact resampling-with-replacement bootstrap draws (seed=${boot.seed}): 95% CI [${boot.ci_low.toFixed(4)}, ${boot.ci_high.toFixed(4)}] vs Welch [${primaryNight.ci_low.toFixed(4)}, ${primaryNight.ci_high.toFixed(4)}].` : ''}
          </div>
          <div>
            <div className="font-medium text-white mb-1">Network / rider interference (SUTVA)</div>
            Both arms share the same 16 night-enabled stores and 240 riders. Surge in free-delivery orders may slightly crowd rider supply and delay control orders, modestly biasing lift.
          </div>
          <div>
            <div className="font-medium text-white mb-1">8-week observation horizon</div>
            Long-term churn protection, reactivation, and annual LTV cannot be resolved from a 56-day experiment window. Also, store-night fixed cost is allocated post-hoc across observed orders.
          </div>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
  Legend,
} from 'recharts';
import type { CubeRow, FilterState, PageId, ZipptoAnalytics } from '../../types/analytics';
import {
  CITIES,
  HOUR_BANDS,
  WEEK_LABELS,
  filterDailyCube,
  filterHourlyCube,
  formatINR,
  formatINRCompact,
  formatNum,
  formatPct,
  matchesPeriod,
  summarize,
} from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';
import { EmptyState } from '../EmptyState';

interface OverviewPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
  filteredRows: CubeRow[];
  onNavigate: (page: PageId) => void;
  onResetFilters: () => void;
}

export function OverviewPage({ data, filters, filteredRows, onNavigate, onResetFilters }: OverviewPageProps) {
  const [trendMode, setTrendMode] = useState<'weekly' | 'daily'>('weekly');

  const { allAgg, nightAgg, dayAgg, nightSharePct } = useMemo(() => {
    const scopeRows = data.cube.filter((r) => {
      if (filters.city !== 'all' && r.c !== filters.city) return false;
      if (!matchesPeriod(r.w, filters.period)) return false;
      if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
      return true;
    });
    const all = summarize(filteredRows);
    const night = summarize(scopeRows.filter((r) => r.n === 1));
    const day = summarize(scopeRows.filter((r) => r.n === 0));
    const totScope = night.orders + day.orders;
    return {
      allAgg: all,
      nightAgg: night,
      dayAgg: day,
      nightSharePct: totScope > 0 ? (night.orders / totScope) * 100 : 0,
    };
  }, [data.cube, filteredRows, filters.city, filters.period, filters.expGroup]);

  // Dynamic executive takeaway numbers from dataset
  const executiveStats = useMemo(() => {
    const blrCtrl = summarize(data.cube.filter((r) => r.w >= 9 && r.n === 1 && r.c === 'Bengaluru' && r.eg === 'control'));
    const mumCtrl = summarize(data.cube.filter((r) => r.w >= 9 && r.n === 1 && r.c === 'Mumbai' && r.eg === 'control'));
    const nw = data.experiment.novelty_weekly;
    return {
      blrCtrlCm: blrCtrl.cmPerOrder,
      mumCtrlCm: mumCtrl.cmPerOrder,
      w9Lift: nw[0]?.lift_pct ?? 0,
      w16Lift: nw[nw.length - 1]?.lift_pct ?? 0,
    };
  }, [data]);

  const weeklyTrend = useMemo(() => {
    const weeks = Array.from(new Set(data.cube.map((r) => r.w))).sort((a, b) => a - b);
    return weeks
      .filter((w) => matchesPeriod(w, filters.period))
      .map((w) => {
        const rows = data.cube.filter((r) => {
          if (r.w !== w) return false;
          if (filters.city !== 'all' && r.c !== filters.city) return false;
          if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
          return true;
        });
        const night = rows.filter((r) => r.n === 1);
        const day = rows.filter((r) => r.n === 0);
        return {
          week: `W${w}`,
          nightOrders: night.reduce((s, r) => s + r.o, 0),
          dayOrders: day.reduce((s, r) => s + r.o, 0),
        };
      });
  }, [data.cube, filters.city, filters.period, filters.expGroup]);

  const dailyTrend = useMemo(() => {
    const byDate = new Map<string, { dayOrders: number; nightOrders: number }>();
    for (const r of filterDailyCube(data.daily_cube, filters)) {
      const cur = byDate.get(r.d) ?? { dayOrders: 0, nightOrders: 0 };
      cur.dayOrders += r.day;
      cur.nightOrders += r.night;
      byDate.set(r.d, cur);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, v]) => ({
        date: d.slice(5),
        dayOrders: v.dayOrders,
        nightOrders: v.nightOrders,
      }));
  }, [data.daily_cube, filters.city, filters.period, filters.expGroup]);

  const cityData = useMemo(() => {
    return CITIES.map((city) => {
      const cRows = data.cube.filter((r) => {
        if (r.c !== city) return false;
        if (!matchesPeriod(r.w, filters.period)) return false;
        if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
        return true;
      });
      const night = summarize(cRows.filter((r) => r.n === 1));
      const day = summarize(cRows.filter((r) => r.n === 0));
      const total = summarize(cRows);
      return {
        city,
        nightCmPerOrder: Number(night.cmPerOrder.toFixed(2)),
        dayCmPerOrder: Number(day.cmPerOrder.toFixed(2)),
        gmvM: Number((total.gmv / 1e6).toFixed(2)),
        netGmvM: Number((total.netGmv / 1e6).toFixed(2)),
      };
    }).sort((a, b) => b.netGmvM - a.netGmvM);
  }, [data.cube, filters.period, filters.expGroup]);

  const hourBandData = useMemo(() => {
    return HOUR_BANDS.map((hb) => {
      const rows = data.cube.filter((r) => {
        if (r.hb !== hb) return false;
        if (filters.city !== 'all' && r.c !== filters.city) return false;
        if (!matchesPeriod(r.w, filters.period)) return false;
        if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
        return true;
      });
      const agg = summarize(rows);
      return {
        band: hb.split(' ')[0],
        fullBand: hb,
        cmPerOrder: Number(agg.cmPerOrder.toFixed(2)),
        orders: agg.orders,
      };
    });
  }, [data.cube, filters.city, filters.period, filters.expGroup]);

  const hourlyDist = useMemo(() => {
    const hRows = filterHourlyCube(data.hourly_cube, { ...filters, band: 'all' });
    return Array.from({ length: 24 }, (_, h) => {
      const orders = hRows.filter((r) => r.h === h).reduce((s, r) => s + r.o, 0);
      return { hour: `${String(h).padStart(2, '0')}:00`, orders, isNight: h < 4 };
    });
  }, [data.hourly_cube, filters]);

  const nightVsDayOps = useMemo(
    () => [
      { metric: 'AOV (₹)', Night: Number(nightAgg.aov.toFixed(2)), Day: Number(dayAgg.aov.toFixed(2)), fmt: 'inr' },
      { metric: 'On-Time (%)', Night: Number(nightAgg.onTimePct.toFixed(2)), Day: Number(dayAgg.onTimePct.toFixed(2)), fmt: 'pct' },
      { metric: 'Refund Rate (%)', Night: Number(nightAgg.refundRatePct.toFixed(2)), Day: Number(dayAgg.refundRatePct.toFixed(2)), fmt: 'pct' },
    ],
    [nightAgg, dayAgg]
  );

  const activePeriodLabel =
    filters.period === 'post_launch'
      ? 'Since Launch (W9–W16)'
      : filters.period === 'pre_launch'
        ? 'Pre-Launch (W1–W8)'
        : filters.period === 'all_16w'
          ? 'All 16 Weeks (W1–W16)'
          : WEEK_LABELS[parseInt(filters.period.slice(1), 10)] ?? filters.period;

  return (
    <div className="space-y-6">
      {/* Problem Statement Section */}
      <section className="bg-[#0B1224] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
          Problem Statement
        </div>
        <h2 className="text-base sm:text-lg font-semibold text-white tracking-tight">
          Zippto Night Owl: Are late-night orders making or losing money?
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
          Zippto launched midnight-to-4 AM grocery delivery across four Indian cities and offered free delivery to a random half of users. The objective is to determine whether late-night orders are profitable, whether free delivery creates customer habits, and what the CFO should do.
        </p>
      </section>

      {/* Executive Takeaway Banner (100% data-driven) */}
      <div className="bg-[#0E1629] border border-blue-500/25 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-400">
            Executive verdict · {data.meta.launch_date} onward (56 nights)
          </div>
          <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight text-balance">
            Modify Night Owl: end blanket free delivery and consolidate low-density cities
          </h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Late-night orders lose <span className="font-mono text-rose-400 font-medium">{formatINR(data.meta.night_cm_per_order, 2, true)}</span>/order overall
            ({formatINRCompact(data.meta.night_cm_total, true)} across {formatNum(data.meta.night_orders_since_launch)} orders)—yet{' '}
            <span className="text-white font-medium">Bengaluru ({formatINR(executiveStats.blrCtrlCm, 2, true)}/order)</span> and{' '}
            <span className="text-white font-medium">Mumbai ({formatINR(executiveStats.mumCtrlCm, 2, true)}/order)</span> are already profitable at full fee,
            and free delivery&apos;s lift decayed from <span className="font-mono">{formatPct(executiveStats.w9Lift, 1, true)}</span> (W9) to{' '}
            <span className="font-mono">{formatPct(executiveStats.w16Lift, 2, true)}</span> (W16).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => onNavigate('questions')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Explore 12 Questions &amp; SQL
          </button>
          <button
            onClick={() => onNavigate('economics')}
            className="px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            Inspect Unit Economics
          </button>
        </div>
      </div>

      {/* Empty State for zero-order slices (e.g. Pre-launch + Night = 0 proving IST conversion!) */}
      {allAgg.orders === 0 ? (
        <EmptyState
          title="No delivered orders match this filter combination"
          description={
            filters.period === 'pre_launch' && (filters.band === 'night' || filters.band === '00-04 Night')
              ? 'Zero night orders (00:00–04:00 IST) exist before launch on 28 Sep 2026—confirming that UTC→IST timestamp normalization eliminated all false pre-launch night orders.'
              : 'Try broadening your city, week, hour-band, or experiment-group filter.'
          }
          actionLabel="Reset Filters"
          onAction={onResetFilters}
        />
      ) : (
        <>
          {/* 8 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <KpiCard
              label="Total Delivered Orders"
              value={formatNum(allAgg.orders)}
              subtext={`Night ${formatNum(nightAgg.orders)} · Day ${formatNum(dayAgg.orders)}`}
            />
            <KpiCard
              label="GMV (Gross)"
              value={formatINRCompact(allAgg.gmv)}
              subtext={`Refunds ${formatINRCompact(allAgg.refunds)} (${formatPct(allAgg.refundRatePct, 2)})`}
            />
            <KpiCard
              label="Net GMV (After Refunds)"
              value={formatINRCompact(allAgg.netGmv)}
              subtext={`Discounts ${formatINRCompact(allAgg.discounts)}`}
            />
            <KpiCard
              label="Average Order Value"
              value={formatINR(allAgg.aov, 2)}
              subtext={`Night ${formatINR(nightAgg.aov, 0)} · Day ${formatINR(dayAgg.aov, 0)}`}
            />
            <KpiCard
              label="Contribution Margin / Order"
              value={formatINR(allAgg.cmPerOrder, 2, true)}
              subtext={`Total ${formatINRCompact(allAgg.cm, true)} · Night ${formatINR(nightAgg.cmPerOrder, 2, true)}`}
              tone={allAgg.cmPerOrder >= 0 ? 'positive' : 'negative'}
            />
            <KpiCard
              label="Night Order Share"
              value={formatPct(nightSharePct, 2)}
              subtext={`00:00–03:59 IST · ${formatNum(nightAgg.orders)} orders`}
              tone="accent"
            />
            <KpiCard
              label="Night Repeat Rate (Full W9–W16)"
              value={formatPct(data.customers.night_repeat_rate_pct, 2)}
              subtext={`Unfiltered · ${formatNum(data.customers.night_repeat_buyers)} of ${formatNum(data.customers.night_buyers)} buyers`}
              tone="accent"
            />
            <KpiCard
              label="On-Time Delivery %"
              value={formatPct(allAgg.onTimePct, 2)}
              subtext={`Night ${formatPct(nightAgg.onTimePct, 1)} · Day ${formatPct(dayAgg.onTimePct, 1)}`}
              tone={allAgg.onTimePct >= 75 ? 'positive' : 'warning'}
            />
          </div>

          {/* Row 1 Charts: Orders by Date / Week + City Profitability */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {trendMode === 'weekly' ? 'Weekly' : 'Daily'} Night vs Day Order Volume
                  </h3>
                  <p className="text-xs text-slate-400">
                    Respects City, Period &amp; Experiment filters · Night launched Week 9 (28 Sep 2026 IST)
                  </p>
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-[#080D1A] border border-slate-800 rounded-lg">
                  <button
                    onClick={() => setTrendMode('weekly')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${trendMode === 'weekly' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    By Week
                  </button>
                  <button
                    onClick={() => setTrendMode('daily')}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${trendMode === 'daily' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  >
                    By Date
                  </button>
                </div>
              </div>
              <div className="h-[290px] w-full">
                {trendMode === 'daily' ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="date" stroke="#64748B" fontSize={10} interval={Math.max(1, Math.floor(dailyTrend.length / 8))} tickLine={false} axisLine={false} />
                      <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTooltip formatter={(val) => `${formatNum(val)} orders`} />} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                      <Area type="monotone" dataKey="dayOrders" name="Day Orders" stackId="1" stroke="#64748B" fill="#334155" fillOpacity={0.65} />
                      <Area type="monotone" dataKey="nightOrders" name="Night Orders" stackId="1" stroke="#60A5FA" fill="#3B82F6" fillOpacity={0.85} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={weeklyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                      <XAxis dataKey="week" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis yAxisId="left" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                      <YAxis yAxisId="right" orientation="right" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTooltip formatter={(val) => formatNum(val)} />} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                      <Bar yAxisId="left" dataKey="dayOrders" name="Day Orders" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      <Bar yAxisId="right" dataKey="nightOrders" name="Night Orders" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-white">Contribution Margin per Order by City</h3>
                <p className="text-xs text-slate-400">Night (green/rose) vs Day (slate) · includes fixed store-night cost</p>
              </div>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cityData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                    <XAxis type="number" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                    <YAxis type="category" dataKey="city" stroke="#94A3B8" fontSize={12} width={82} tickLine={false} axisLine={false} />
                    <ReferenceLine x={0} stroke="#475569" strokeWidth={1.5} />
                    <Tooltip content={<ChartTooltip formatter={(val) => formatINR(val, 2, true)} />} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Bar dataKey="dayCmPerOrder" name="Day CM / Order" fill="#475569" radius={[0, 4, 4, 0]} barSize={14} />
                    <Bar dataKey="nightCmPerOrder" name="Night CM / Order" radius={[4, 4, 4, 4]} barSize={14}>
                      {cityData.map((entry) => (
                        <Cell key={entry.city} fill={entry.nightCmPerOrder >= 0 ? '#10B981' : '#F43F5E'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 2 Charts: GMV by City + Night vs Day Operational Comparison */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-white">GMV &amp; Net GMV by City (₹ Millions)</h3>
                <p className="text-xs text-slate-400">Ranked highest to lowest · Net GMV subtracts linked order refunds</p>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cityData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="city" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}M`} />
                    <Tooltip content={<ChartTooltip formatter={(val) => `₹${val.toFixed(2)}M`} />} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Bar dataKey="gmvM" name="Gross GMV (₹M)" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="netGmvM" name="Net GMV (₹M)" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-white">Night vs Day: Basket, SLA &amp; Refund Performance</h3>
                <p className="text-xs text-slate-400">Respects active City, Period, and Experiment filters</p>
              </div>
              <div className="space-y-4 flex-1 flex flex-col justify-center">
                {nightVsDayOps.map((item) => {
                  const maxVal = Math.max(item.Night, item.Day, 1);
                  const nPct = Math.min(100, (item.Night / maxVal) * 100);
                  const dPct = Math.min(100, (item.Day / maxVal) * 100);
                  const fmt = (v: number) => (item.fmt === 'inr' ? formatINR(v, 2) : formatPct(v, 2));
                  return (
                    <div key={item.metric} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{item.metric}</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          Night <span className="text-violet-300 font-medium">{fmt(item.Night)}</span> · Day <span className="text-blue-300 font-medium">{fmt(item.Day)}</span>
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 w-full bg-[#080D1A] rounded-full overflow-hidden">
                          <div className="h-full bg-violet-500 rounded-full" style={{ width: `${nPct}%` }} />
                        </div>
                        <div className="h-2 w-full bg-[#080D1A] rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500/70 rounded-full" style={{ width: `${dPct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 3 Charts: Hour-Band CM + 24-Hour Order Distribution */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-white">Contribution Margin by 4-Hour Band</h3>
                <p className="text-xs text-slate-400">Only the 00–04 Night band turns margin-negative</p>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourBandData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="band" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                    <ReferenceLine y={0} stroke="#64748B" />
                    <Tooltip content={<ChartTooltip formatter={(val) => formatINR(val, 2, true)} />} />
                    <Bar dataKey="cmPerOrder" name="CM / Order" radius={[4, 4, 0, 0]} maxBarSize={42}>
                      {hourBandData.map((entry) => (
                        <Cell key={entry.fullBand} fill={entry.cmPerOrder < 0 ? '#F43F5E' : entry.band === '04-08' ? '#8B5CF6' : '#3B82F6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">Hourly Order Distribution ({activePeriodLabel}, IST)</h3>
                  <p className="text-xs text-slate-400">
                    Respects active City, Period/Week &amp; Experiment filters · Hours 00:00–03:59 in violet are Night Owl
                  </p>
                </div>
                <span className="text-xs text-slate-500">All 24 hours · Asia/Kolkata</span>
              </div>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hourlyDist} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                    <XAxis dataKey="hour" stroke="#64748B" fontSize={10} interval={1} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(1)}k`} />
                    <Tooltip content={<ChartTooltip formatter={(val) => `${formatNum(val)} orders`} />} />
                    <Bar dataKey="orders" name="Delivered Orders" radius={[3, 3, 0, 0]} maxBarSize={22}>
                      {hourlyDist.map((entry) => (
                        <Cell key={entry.hour} fill={entry.isNight ? '#8B5CF6' : '#3B82F6'} fillOpacity={entry.isNight ? 0.95 : 0.65} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

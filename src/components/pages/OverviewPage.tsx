import { useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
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

interface OverviewPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
  filteredRows: CubeRow[];
  onNavigate: (page: PageId) => void;
}

export function OverviewPage({ data, filters, filteredRows, onNavigate }: OverviewPageProps) {
  // Compute filtered night & day metrics respecting city/period/expGroup (ignoring band filter for direct comparison!)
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

  // Weekly Night vs Day trend across selected period (always shows W9-W16 or W1-W16 cleanly)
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
        const nOrd = night.reduce((s, r) => s + r.o, 0);
        const dOrd = day.reduce((s, r) => s + r.o, 0);
        const nCm = night.reduce((s, r) => s + r.cm, 0);
        return {
          week: `W${w}`,
          nightOrders: nOrd,
          dayOrders: dOrd,
          nightCmPerOrder: nOrd > 0 ? Number((nCm / nOrd).toFixed(2)) : 0,
        };
      });
  }, [data.cube, filters.city, filters.period, filters.expGroup]);

  // City profitability comparison (uses filtered night rows vs day rows)
  const cityProfit = useMemo(() => {
    return CITIES.map((city) => {
      const cRows = data.cube.filter((r) => {
        if (r.c !== city) return false;
        if (!matchesPeriod(r.w, filters.period)) return false;
        if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
        return true;
      });
      const night = summarize(cRows.filter((r) => r.n === 1));
      const day = summarize(cRows.filter((r) => r.n === 0));
      return {
        city,
        nightCmPerOrder: Number(night.cmPerOrder.toFixed(2)),
        dayCmPerOrder: Number(day.cmPerOrder.toFixed(2)),
        nightOrders: night.orders,
        netGmv: night.netGmv + day.netGmv,
      };
    });
  }, [data.cube, filters.period, filters.expGroup]);

  // Hour-band CM per order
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
        band: hb.replace(' ', '\n').split('\n')[0],
        fullBand: hb,
        cmPerOrder: Number(agg.cmPerOrder.toFixed(2)),
        orders: agg.orders,
        isNight: hb.startsWith('00-04'),
      };
    });
  }, [data.cube, filters.city, filters.period, filters.expGroup]);

  // Hourly distribution (post-launch IST 0..23)
  const hourlyDist = useMemo(() => {
    const hRows = filterHourlyCube(data.hourly_cube, { ...filters, band: 'all' });
    return Array.from({ length: 24 }, (_, h) => {
      const matching = hRows.filter((r) => r.h === h);
      const orders = matching.reduce((s, r) => s + r.o, 0);
      return {
        hour: `${String(h).padStart(2, '0')}:00`,
        orders,
        isNight: h < 4,
      };
    });
  }, [data.hourly_cube, filters]);

  return (
    <div className="space-y-6">
      {/* Executive Takeaway Banner */}
      <div className="bg-[#0E1629] border border-blue-500/25 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-400">
            Executive verdict · Since launch (W9–W16, 28 Sep – 22 Nov 2026 IST)
          </div>
          <h2 className="text-lg sm:text-xl font-semibold text-white tracking-tight text-balance">
            Modify Night Owl: end blanket free delivery and consolidate Gurugram &amp; Hyderabad hubs
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Late-night orders lose <span className="font-mono text-rose-400 font-medium">−₹21.52</span>/order overall
            (−₹6.32L across 29,343 orders), driven by fixed dark-store density and the ₹25 fee waiver—yet{' '}
            <span className="text-white font-medium">Bengaluru (+₹10.58/order)</span> and{' '}
            <span className="text-white font-medium">Mumbai (+₹4.31/order)</span> are already profitable at full fee,
            and free delivery&apos;s lift decayed from <span className="font-mono">+36.6%</span> in Week 9 to{' '}
            <span className="font-mono">−0.03%</span> in Week 16.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => onNavigate('memo')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Read CFO Memo
          </button>
          <button
            onClick={() => onNavigate('economics')}
            className="px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            Inspect Unit Economics
          </button>
        </div>
      </div>

      {/* 8 KPI Cards (4x2 responsive grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <KpiCard
          label="Total Delivered Orders"
          value={formatNum(allAgg.orders)}
          subtext={`AOV ${formatINR(allAgg.aov, 0)} · Refund ${formatPct(allAgg.refundRatePct, 2)}`}
        />
        <KpiCard
          label="Night Order Share"
          value={formatPct(nightSharePct, 2)}
          subtext={`${formatNum(nightAgg.orders)} night orders (00–04 IST)`}
          tone="accent"
        />
        <KpiCard
          label="Night GMV"
          value={formatINRCompact(nightAgg.gmv)}
          subtext={`Net GMV ${formatINRCompact(nightAgg.netGmv)} · AOV ${formatINR(nightAgg.aov, 0)}`}
        />
        <KpiCard
          label="Day GMV"
          value={formatINRCompact(dayAgg.gmv)}
          subtext={`Net GMV ${formatINRCompact(dayAgg.netGmv)} · AOV ${formatINR(dayAgg.aov, 0)}`}
        />
        <KpiCard
          label="Night CM / Order"
          value={nightAgg.orders > 0 ? formatINR(nightAgg.cmPerOrder, 2, true) : '—'}
          subtext={nightAgg.orders > 0 ? `Total ${formatINRCompact(nightAgg.cm, true)}` : 'No night orders in period'}
          tone={nightAgg.cmPerOrder >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Day CM / Order"
          value={dayAgg.orders > 0 ? formatINR(dayAgg.cmPerOrder, 2, true) : '—'}
          subtext={dayAgg.orders > 0 ? `Total ${formatINRCompact(dayAgg.cm, true)}` : 'No day orders in period'}
          tone={dayAgg.cmPerOrder >= 0 ? 'positive' : 'negative'}
        />
        <KpiCard
          label="Night Repeat Rate (All)"
          value={formatPct(data.customers.night_repeat_rate_pct, 2)}
          subtext={`${formatNum(data.customers.night_repeat_buyers)} of ${formatNum(data.customers.night_buyers)} night buyers`}
          tone="accent"
        />
        <KpiCard
          label="Night On-Time Delivery"
          value={nightAgg.orders > 0 ? formatPct(nightAgg.onTimePct, 2) : '—'}
          subtext={nightAgg.orders > 0 ? `vs Day ${formatPct(dayAgg.onTimePct, 2)} (avg ${nightAgg.avgMinutes.toFixed(1)}m)` : 'Post-launch only'}
          tone={nightAgg.onTimePct >= 80 ? 'positive' : 'warning'}
        />
      </div>

      {/* Row 1 Charts: Weekly Trend + City Profitability */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Weekly Night vs Day Order Volume</h3>
              <p className="text-xs text-slate-400">Night delivery launched in Week 9 (28 Sep 2026 IST)</p>
            </div>
            <span className="text-xs text-slate-500">Orders · IST</span>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="week" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="right" orientation="right" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  content={
                    <ChartTooltip
                      formatter={(val, name) =>
                        name.includes('CM') ? formatINR(val, 2, true) : formatNum(val)
                      }
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar yAxisId="left" dataKey="dayOrders" name="Day Orders" fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar yAxisId="right" dataKey="nightOrders" name="Night Orders" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Line yAxisId="right" type="monotone" dataKey="nightCmPerOrder" name="Night CM / Order (₹)" stroke="#A78BFA" strokeWidth={2} dot={{ r: 3 }} hide />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Contribution Margin per Order by City</h3>
              <p className="text-xs text-slate-400">Night (blue/rose) vs Day (slate) · includes store-night cost</p>
            </div>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityProfit} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                <XAxis type="number" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                <YAxis type="category" dataKey="city" stroke="#94A3B8" fontSize={12} width={82} tickLine={false} axisLine={false} />
                <ReferenceLine x={0} stroke="#475569" strokeWidth={1.5} />
                <Tooltip content={<ChartTooltip formatter={(val) => formatINR(val, 2, true)} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar dataKey="dayCmPerOrder" name="Day CM / Order" fill="#475569" radius={[0, 4, 4, 0]} barSize={14} />
                <Bar dataKey="nightCmPerOrder" name="Night CM / Order" radius={[4, 4, 4, 4]} barSize={14}>
                  {cityProfit.map((entry) => (
                    <Cell
                      key={entry.city}
                      fill={entry.nightCmPerOrder >= 0 ? '#10B981' : '#F43F5E'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2 Charts: Hour-Band CM + 24-Hour Order Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Contribution Margin by 4-Hour Band</h3>
            <p className="text-xs text-slate-400">Only the 00–04 Night band turns margin-negative</p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourBandData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="band" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#64748B" />
                <Tooltip content={<ChartTooltip formatter={(val) => formatINR(val, 2, true)} />} />
                <Bar dataKey="cmPerOrder" name="CM / Order" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {hourBandData.map((entry) => (
                    <Cell
                      key={entry.fullBand}
                      fill={entry.cmPerOrder < 0 ? '#F43F5E' : entry.band === '04-08' ? '#8B5CF6' : '#3B82F6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Hourly Order Distribution (Since Launch, IST)</h3>
              <p className="text-xs text-slate-400">Hours 00:00–03:59 highlighted in violet represent the Night Owl window</p>
            </div>
            <span className="text-xs text-slate-500">All 24 hours · Asia/Kolkata</span>
          </div>
          <div className="h-[260px] w-full">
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
    </div>
  );
}

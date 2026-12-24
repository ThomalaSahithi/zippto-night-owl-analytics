import { useMemo, useState } from 'react';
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
import { Calendar, RotateCcw } from 'lucide-react';
import type { FilterState, ZipptoAnalytics } from '../../types/analytics';
import { WEEK_LABELS, formatNum } from '../../utils/dataEngine';
import { computeCityForecast, getCityDailyNightSeries } from '../../utils/forecastEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';

interface ForecastPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
}

const MIN_DATE = '2026-09-28';
const MAX_DATE = '2026-11-22';

export function ForecastPage({ data, filters }: ForecastPageProps) {
  const [granularity, setGranularity] = useState<'weekly' | 'daily'>('weekly');
  const [customStart, setCustomStart] = useState<string>(MIN_DATE);
  const [customEnd, setCustomEnd] = useState<string>(MAX_DATE);
  const [useCustomDates, setUseCustomDates] = useState(false);

  const isSingleWeek = /^W(9|1[0-6])$/.test(filters.period);
  const selectedWeek = isSingleWeek ? parseInt(filters.period.slice(1), 10) : null;
  const isPreLaunch = filters.period === 'pre_launch';

  // Compute effective requested range (custom dates override global week selector; single week highlights & falls back cleanly)
  const effectiveDates = useMemo(() => {
    if (useCustomDates) {
      return { start: customStart, end: customEnd };
    }
    if (selectedWeek !== null) {
      const startDt = new Date(Date.UTC(2026, 7, 3 + (selectedWeek - 1) * 7));
      const endDt = new Date(Date.UTC(2026, 7, 3 + (selectedWeek - 1) * 7 + 6));
      return {
        start: startDt.toISOString().slice(0, 10),
        end: endDt.toISOString().slice(0, 10),
      };
    }
    return { start: MIN_DATE, end: MAX_DATE };
  }, [useCustomDates, customStart, customEnd, selectedWeek]);

  const fc = useMemo(
    () =>
      computeCityForecast(
        data.daily_cube,
        data.forecast,
        filters.city,
        effectiveDates.start,
        effectiveDates.end
      ),
    [data.daily_cube, data.forecast, filters.city, effectiveDates.start, effectiveDates.end]
  );

  const val = fc.validation;

  // Actual summary for the selected date/week window (when narrowed)
  const windowSummary = useMemo(() => {
    const start = effectiveDates.start < MIN_DATE ? MIN_DATE : effectiveDates.start;
    const end = effectiveDates.end > MAX_DATE ? MAX_DATE : effectiveDates.end;
    if (start > end) return null;
    const rows = getCityDailyNightSeries(data.daily_cube, filters.city, start, end);
    const total = rows.reduce((s, r) => s + r.actual, 0);
    const avg = rows.length > 0 ? total / rows.length : 0;
    const peak = rows.reduce((best, r) => (r.actual > best.actual ? r : best), rows[0]);
    return { start, end, days: rows.length, total, avg, peak };
  }, [data.daily_cube, filters.city, effectiveDates.start, effectiveDates.end]);

  const weeklyChart = fc.weekly.map((w) => ({
    ...w,
    pi95: w.lo95 !== null && w.hi95 !== null ? [w.lo95, w.hi95] : null,
    pi80: w.lo80 !== null && w.hi80 !== null ? [w.lo80, w.hi80] : null,
  }));

  const dailyChart = fc.daily.map((d) => ({
    ...d,
    dateShort: d.date.slice(5),
    pi95: d.lo95 !== null && d.hi95 !== null ? [d.lo95, d.hi95] : null,
  }));

  // Dynamic Y-domains so smaller cities (Gurugram, Hyderabad) scale properly
  const wkVals = weeklyChart.flatMap((w) =>
    [w.actual, w.forecast, w.lo95, w.hi95].filter((v): v is number => v !== null)
  );
  const wkMin = Math.max(0, Math.floor((Math.min(...wkVals) * 0.9) / 25) * 25);
  const wkMax = Math.ceil((Math.max(...wkVals) * 1.08) / 25) * 25;

  const dyVals = dailyChart.flatMap((d) =>
    [d.actual, d.forecast, d.lo95, d.hi95].filter((v): v is number => v !== null)
  );
  const dyMin = Math.max(0, Math.floor((Math.min(...dyVals) * 0.88) / 10) * 10);
  const dyMax = Math.ceil((Math.max(...dyVals) * 1.1) / 10) * 10;

  const forecast4wTotal = fc.weekly
    .filter((w) => w.is_forecast)
    .reduce((s, w) => s + (w.forecast ?? 0), 0);

  const cityLabel = filters.city === 'all' ? 'All 4 Cities' : filters.city;
  const lastActualWeekLabel = fc.weekly.filter((w) => !w.is_forecast).slice(-1)[0]?.week;
  const hasNarrowWindow = useCustomDates && (customStart !== MIN_DATE || customEnd !== MAX_DATE);

  const resetDates = () => {
    setCustomStart(MIN_DATE);
    setCustomEnd(MAX_DATE);
    setUseCustomDates(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Four-Week Night Demand Forecast — {cityLabel}
          </h2>
          <p className="text-xs text-slate-400">
            OLS linear trend + day-of-week seasonality fit on {fc.train_days} daily nights ({fc.train_start} – {fc.train_end} IST) · Live client-side recalculation from <span className="font-mono">daily_cube</span>
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#0E1629] border border-slate-800 rounded-lg">
          <button
            onClick={() => setGranularity('weekly')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              granularity === 'weekly' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Weekly View
          </button>
          <button
            onClick={() => setGranularity('daily')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              granularity === 'daily' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Daily Series ({fc.daily.length} days)
          </button>
        </div>
      </div>

      {/* Custom Training / Date Window Controls */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="flex items-center gap-1.5 text-slate-400 font-medium">
            <Calendar className="w-3.5 h-3.5 text-violet-400" />
            Training date range
          </span>
          <input
            type="date"
            aria-label="Forecast training start date"
            min={MIN_DATE}
            max={customEnd}
            value={useCustomDates ? customStart : effectiveDates.start}
            onChange={(e) => {
              if (!e.target.value) return;
              setCustomStart(e.target.value);
              if (!useCustomDates) setCustomEnd(effectiveDates.end);
              setUseCustomDates(true);
            }}
            className="h-8 px-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            aria-label="Forecast training end date"
            min={customStart}
            max={MAX_DATE}
            value={useCustomDates ? customEnd : effectiveDates.end}
            onChange={(e) => {
              if (!e.target.value) return;
              setCustomEnd(e.target.value);
              if (!useCustomDates) setCustomStart(effectiveDates.start);
              setUseCustomDates(true);
            }}
            className="h-8 px-2.5 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          {useCustomDates && (
            <button
              onClick={resetDates}
              className="h-8 px-2.5 rounded-lg border border-slate-700/80 text-xs text-slate-300 hover:text-white hover:bg-slate-800 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Full 56 days
            </button>
          )}
        </div>
        {windowSummary && (hasNarrowWindow || selectedWeek !== null) && (
          <div className="text-xs text-slate-300 font-mono tabular-nums">
            Selected window: <span className="text-white font-semibold">{formatNum(windowSummary.total)}</span> orders ({windowSummary.avg.toFixed(1)}/night · peak {windowSummary.peak.date.slice(5)}: {formatNum(windowSummary.peak.actual)})
          </div>
        )}
      </div>

      {/* Honest statistical notices for pre-launch / short window / custom refit */}
      {(isPreLaunch || fc.history_note || (!fc.used_official && !isPreLaunch)) && (
        <div className="bg-blue-500/10 border border-blue-500/25 rounded-xl px-4 py-3 text-xs text-blue-100 leading-relaxed space-y-1">
          <div className="font-semibold text-white">
            Active Forecast Model: {cityLabel} · {fc.train_days} training nights ({fc.train_start} – {fc.train_end})
          </div>
          {isPreLaunch && (
            <p className="text-slate-300">
              No night orders existed before <span className="font-medium text-white">28 Sep 2026 (W9)</span>. Showing {cityLabel}&apos;s post-launch night demand forecast fitted on all 56 available nights.
            </p>
          )}
          {fc.history_note && (
            <p className="text-amber-200">{fc.history_note}</p>
          )}
          {!fc.used_official && !fc.history_note && !isPreLaunch && (
            <p className="text-slate-300">
              OLS linear trend + day-of-week seasonality recalculated dynamically using <span className="font-medium text-white">{cityLabel}&apos;s</span> actual historical night orders inside the selected window ({selectedWeek !== null ? `global week highlight: ${WEEK_LABELS[selectedWeek]}` : `${fc.train_days} nights`}).
            </p>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="4-Week Projected Total"
          value={formatNum(forecast4wTotal)}
          subtext={`Next 4 weeks · ${cityLabel}`}
          tone="accent"
        />
        <KpiCard
          label="Trend Slope"
          value={`${fc.slope_per_week > 0 ? '+' : ''}${fc.slope_per_week.toFixed(1)} / wk`}
          subtext={`${fc.slope_per_day.toFixed(2)} orders/day across ${fc.train_days} nights`}
          tone={fc.slope_per_week < 0 ? 'warning' : 'positive'}
        />
        <KpiCard
          label="Holdout MAPE (Trend+DOW)"
          value={fc.validation_available ? `${val.mape.toFixed(2)}%` : 'N/A'}
          subtext={
            fc.validation_available
              ? `MAE ${val.mae.toFixed(1)} · RMSE ${val.rmse.toFixed(1)} orders/day`
              : (fc.validation_note ?? 'Need ≥ 21 days for backtest')
          }
        />
        <KpiCard
          label="Naive Lag-7 Benchmark"
          value={fc.validation_available ? `${val.naive_mape.toFixed(2)}%` : 'N/A'}
          subtext={
            fc.validation_available
              ? `MAE ${val.naive_mae.toFixed(1)} (${val.naive_mape < val.mape ? 'beats linear trend!' : 'higher error than trend'})`
              : 'Requires ≥ 21 days for holdout'
          }
          tone={fc.validation_available && val.naive_mape < val.mape ? 'positive' : 'default'}
        />
      </div>

      {/* Main Forecast Chart */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {granularity === 'weekly'
                ? `Actual vs Forecast Weekly Night Orders — ${cityLabel}`
                : `Daily Night Orders with 95% Prediction Interval — ${cityLabel}`}
            </h3>
            <p className="text-xs text-slate-400">
              Shaded band shows 95% prediction interval accounting for residual variance and parameter uncertainty
            </p>
          </div>
          <span className="text-xs text-slate-500">Orders · 00:00–03:59 IST</span>
        </div>
        <div className="h-[320px] w-full">
          {granularity === 'weekly' ? (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklyChart} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="week" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[wkMin, wkMax]} />
                {lastActualWeekLabel && (
                  <ReferenceLine x={lastActualWeekLabel} stroke="#475569" strokeDasharray="4 4" label={{ value: 'Forecast →', fill: '#94A3B8', fontSize: 10, position: 'insideTopLeft' }} />
                )}
                {selectedWeek !== null && (
                  <ReferenceLine x={`W${selectedWeek}`} stroke="#F59E0B" strokeDasharray="3 3" />
                )}
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as typeof weeklyChart[number];
                    return (
                      <div className="bg-[#0B1224] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs shadow-xl space-y-1">
                        <div className="font-semibold text-white border-b border-slate-800 pb-1">{row.label}</div>
                        {row.actual !== null && (
                          <div className="flex justify-between gap-4">
                            <span className="text-slate-400">Actual</span>
                            <span className="font-mono text-white font-semibold">{formatNum(row.actual)}</span>
                          </div>
                        )}
                        {row.forecast !== null && (
                          <>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">Forecast</span>
                              <span className="font-mono text-violet-300 font-semibold">{formatNum(row.forecast)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">80% PI</span>
                              <span className="font-mono text-slate-300">[{formatNum(row.lo80 ?? 0)}, {formatNum(row.hi80 ?? 0)}]</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">95% PI</span>
                              <span className="font-mono text-slate-300">[{formatNum(row.lo95 ?? 0)}, {formatNum(row.hi95 ?? 0)}]</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Area type="monotone" dataKey="pi95" fill="#8B5CF6" fillOpacity={0.14} stroke="none" name="95% PI" />
                <Line type="monotone" dataKey="actual" name="Actual Orders" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 4 }} connectNulls={false} />
                <Line type="monotone" dataKey="forecast" name="Forecast Orders" stroke="#A78BFA" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 4 }} connectNulls={false} />
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailyChart} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="dateShort" stroke="#64748B" fontSize={10} interval={Math.max(2, Math.floor(dailyChart.length / 12))} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[dyMin, dyMax]} />
                <Tooltip content={<ChartTooltip formatter={(val) => `${formatNum(Math.round(val))} orders`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Area type="monotone" dataKey="pi95" fill="#8B5CF6" fillOpacity={0.15} stroke="none" name="95% PI" />
                <Line type="monotone" dataKey="actual" name="Actual" stroke="#3B82F6" strokeWidth={1.8} dot={false} />
                <Line type="monotone" dataKey="forecast" name="Forecast" stroke="#A78BFA" strokeWidth={2} dot={false} strokeDasharray="4 4" />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Holdout Validation + Day-of-Week Seasonality */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Day-of-Week Seasonality Effect — {cityLabel}</h3>
            <p className="text-xs text-slate-400">Difference in nightly order volume vs Monday baseline (IST)</p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fc.dow_effects} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="dow" stroke="#94A3B8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <ReferenceLine y={0} stroke="#64748B" />
                <Tooltip content={<ChartTooltip formatter={(val) => `${val > 0 ? '+' : ''}${val.toFixed(1)} orders/night`} />} />
                <Bar dataKey="effect" name="DOW Effect" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {fc.dow_effects.map((d) => (
                    <Cell key={d.dow} fill={d.effect >= 0 ? '#3B82F6' : '#475569'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {fc.validation_available && val.naive_mape < val.mape
                ? 'Honest Model Validation & Why Naive Lag-7 Won'
                : 'Model Validation Summary'}
            </h3>
            <p className="text-xs text-slate-400">
              Chronological split: {val.train_window} → {val.test_window}
            </p>
          </div>
          {fc.validation_available ? (
            <p className="text-xs text-slate-300 leading-relaxed">
              For <span className="text-white font-medium">{cityLabel}</span>, the naive seasonal lag-7 baseline achieved{' '}
              <span className="font-mono text-emerald-400">MAPE {val.naive_mape.toFixed(2)}%, MAE {val.naive_mae.toFixed(1)}</span>{' '}
              vs the linear-trend + day-of-week model{' '}
              <span className="font-mono text-amber-300">MAPE {val.mape.toFixed(2)}%, MAE {val.mae.toFixed(1)}</span>.
            </p>
          ) : (
            <p className="text-xs text-amber-200 leading-relaxed">{fc.validation_note}</p>
          )}
          <p className="text-xs text-slate-400 leading-relaxed">
            <span className="text-slate-200 font-medium">Caveat:</span> Early post-launch weeks included free-delivery novelty decay in the treatment arm—extrapolating a linear slope forward can misstate steady-state demand (recent 2-week run-rate for {cityLabel}: <span className="text-white font-mono">~{formatNum(fc.recent_2w_avg)}</span> orders/week).
          </p>
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 text-left font-medium">Week</th>
                  <th className="py-2 text-right font-medium">Point Forecast</th>
                  <th className="py-2 text-right font-medium">80% PI</th>
                  <th className="py-2 text-right font-medium">95% PI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {fc.weekly.filter((w) => w.is_forecast).map((w) => (
                  <tr key={w.week}>
                    <td className="py-2 font-sans text-white font-medium">{w.label}</td>
                    <td className="py-2 text-right text-violet-300">{formatNum(w.forecast ?? 0)}</td>
                    <td className="py-2 text-right text-slate-300">{formatNum(w.lo80 ?? 0)}–{formatNum(w.hi80 ?? 0)}</td>
                    <td className="py-2 text-right text-slate-400">{formatNum(w.lo95 ?? 0)}–{formatNum(w.hi95 ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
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
import type { ZipptoAnalytics } from '../../types/analytics';
import { formatNum } from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';

interface ForecastPageProps {
  data: ZipptoAnalytics;
}

export function ForecastPage({ data }: ForecastPageProps) {
  const [granularity, setGranularity] = useState<'weekly' | 'daily'>('weekly');
  const fc = data.forecast;
  const val = fc.validation;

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

  const forecast4wTotal = fc.weekly
    .filter((w) => w.is_forecast)
    .reduce((s, w) => s + (w.forecast ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Four-Week Night Demand Forecast (W17–W20)</h2>
          <p className="text-xs text-slate-400">
            OLS linear trend + day-of-week seasonality fit on 56 daily nights (28 Sep – 22 Nov 2026 IST) · Chronological 14-day holdout validation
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
            Daily Series (84 days)
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="4-Week Projected Total"
          value={formatNum(forecast4wTotal)}
          subtext="W17–W20 projected night orders"
          tone="accent"
        />
        <KpiCard
          label="Trend Slope"
          value={`${fc.slope_per_week > 0 ? '+' : ''}${fc.slope_per_week.toFixed(1)} / wk`}
          subtext={`${fc.slope_per_day.toFixed(2)} orders/day across 8 weeks`}
          tone="warning"
        />
        <KpiCard
          label="Holdout MAPE (Trend+DOW)"
          value={`${val.mape.toFixed(2)}%`}
          subtext={`MAE ${val.mae.toFixed(1)} · RMSE ${val.rmse.toFixed(1)} orders/day`}
        />
        <KpiCard
          label="Naive Lag-7 Benchmark"
          value={`${val.naive_mape.toFixed(2)}%`}
          subtext={`MAE ${val.naive_mae.toFixed(1)} orders/day (beats linear trend!)`}
          tone="positive"
        />
      </div>

      {/* Main Forecast Chart */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {granularity === 'weekly'
                ? 'Actual (W9–W16) vs Forecast (W17–W20) Weekly Night Orders'
                : 'Daily Night Orders with 95% Prediction Interval'}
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
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[2900, 4200]} />
                <ReferenceLine x="W16" stroke="#475569" strokeDasharray="4 4" label={{ value: 'Forecast →', fill: '#94A3B8', fontSize: 10, position: 'insideTopLeft' }} />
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
                <XAxis dataKey="dateShort" stroke="#64748B" fontSize={10} interval={5} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[380, 680]} />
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
            <h3 className="text-sm font-semibold text-white">Day-of-Week Seasonality Effect (vs Monday Baseline)</h3>
            <p className="text-xs text-slate-400">Difference in nightly order volume by day of week (IST)</p>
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
            <h3 className="text-sm font-semibold text-white">Honest Model Validation &amp; Why Naive Lag-7 Won</h3>
            <p className="text-xs text-slate-400">Chronological split: {val.train_window} → {val.test_window}</p>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            In chronological backtesting over the last 14 days (W15–W16), the <span className="text-white font-medium">naive seasonal lag-7 baseline</span> achieved a lower error (<span className="font-mono text-emerald-400">MAPE {val.naive_mape.toFixed(2)}%, MAE {val.naive_mae.toFixed(1)}</span>) than the linear-trend + day-of-week model (<span className="font-mono text-amber-300">MAPE {val.mape.toFixed(2)}%, MAE {val.mae.toFixed(1)}</span>).
          </p>
          <p className="text-xs text-slate-400 leading-relaxed">
            <span className="text-slate-200 font-medium">Why?</span> The steepest decline happened in Weeks 9–11 when free-delivery novelty wore off in the treatment arm—not as a permanent downward trend. Extrapolating a linear slope forward likely <span className="text-white">understates</span> steady-state W17–W20 demand (closer to the flat W15–W16 run-rate of ~{formatNum(Math.round(fc.weekly.filter((w) => !w.is_forecast).slice(-2).reduce((s, w) => s + (w.actual ?? 0), 0) / 2))} orders/week).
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

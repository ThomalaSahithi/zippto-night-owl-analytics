import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { ZipptoAnalytics } from '../../types/analytics';
import { formatINR, formatNum, formatPct } from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';

interface CustomersPageProps {
  data: ZipptoAnalytics;
}

function heatBg(pct: number): string {
  if (pct >= 80) return 'rgba(59, 130, 246, 0.55)';
  if (pct >= 55) return 'rgba(59, 130, 246, 0.42)';
  if (pct >= 40) return 'rgba(59, 130, 246, 0.30)';
  if (pct >= 28) return 'rgba(59, 130, 246, 0.20)';
  return 'rgba(59, 130, 246, 0.11)';
}

export function CustomersPage({ data }: CustomersPageProps) {
  const { night_buyers, night_repeat_buyers, night_repeat_rate_pct, freq_buckets, cohort_matrix, segments, did_day_orders } = data.customers;
  const totalUsers = data.meta.assigned_users_total;
  const nightBuyerSharePct = totalUsers > 0 ? (night_buyers / totalUsers) * 100 : 0;
  const expDay = data.experiment.metrics.find((m) => m.key === 'day_orders_per_user');

  const segCompareChart = segments.slice(0, 2).map((s) => ({
    segment: s.segment.startsWith('Night') ? 'Night Users (1+ night)' : 'Day-Only Users',
    'Pre-Launch Day Orders': s.pre_day_orders_per_cust,
    'Post-Launch Day Orders': s.post_day_orders_per_cust,
    'Post-Launch Night Orders': s.post_night_orders_per_cust,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Customer Retention, Cohorts &amp; Cross-Time Habit Analysis</h2>
        <p className="text-xs text-slate-400">
          Evaluates repeat night ordering and the bonus question: do night users order more during the day too? (Observational comparisons labeled explicitly)
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Unique Night Buyers"
          value={formatNum(night_buyers)}
          subtext={`${nightBuyerSharePct.toFixed(2)}% of ${formatNum(totalUsers)} customer base`}
          tone="accent"
        />
        <KpiCard
          label="Night Repeat Rate (2+)"
          value={formatPct(night_repeat_rate_pct, 2)}
          subtext={`${formatNum(night_repeat_buyers)} placed 2+ night orders`}
          tone="positive"
        />
        <KpiCard
          label="Night User Day Orders"
          value={segments[0].post_day_orders_per_cust.toFixed(2)}
          subtext={`vs ${segments[1].post_day_orders_per_cust.toFixed(2)} day-only users`}
        />
        <KpiCard
          label="Night User Total Orders"
          value={segments[0].post_total_orders_per_cust.toFixed(2)}
          subtext={`GMV ${formatINR(segments[0].post_total_gmv_per_cust, 0)} vs ${formatINR(segments[1].post_total_gmv_per_cust, 0)}`}
          tone="accent"
        />
      </div>

      {/* Frequency Distribution + Bonus Observational Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Night Order Frequency Distribution</h3>
            <p className="text-xs text-slate-400">8-week order count among {formatNum(night_buyers)} customers who tried Night Owl</p>
          </div>
          <div className="h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={freq_buckets} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="bucket" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatter={(val) => `${formatNum(val)} customers`} />} />
                <Bar dataKey="customers" name="Customers" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[11px] font-mono tabular-nums text-slate-400">
            {freq_buckets.map((b) => (
              <div key={b.bucket}>{b.pct}%</div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Bonus: Do Night Users Order More During the Day?</h3>
              <p className="text-xs text-slate-400">Observational comparison · Pre-launch (W1–W8) vs Post-launch (W9–W16) per customer</p>
            </div>
            <span className="text-xs text-amber-400 font-medium">No day spillover observed</span>
          </div>
          <div className="h-[265px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={segCompareChart} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="segment" stroke="#94A3B8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatter={(val) => `${val.toFixed(2)} orders / cust`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Bar dataKey="Pre-Launch Day Orders" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={44} />
                <Bar dataKey="Post-Launch Day Orders" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={44} />
                <Bar dataKey="Post-Launch Night Orders" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
            Diff-in-diff daytime change (post minus pre): Night users <span className="font-mono text-slate-200">{did_day_orders.night_users_change >= 0 ? '+' : ''}{did_day_orders.night_users_change.toFixed(3)}</span> vs Day-only users <span className="font-mono text-slate-200">{did_day_orders.day_only_change >= 0 ? '+' : ''}{did_day_orders.day_only_change.toFixed(3)}</span> orders/customer. Night orders appear mostly <span className="text-white font-medium">incremental</span> rather than cannibalizing daytime, and do <span className="text-white font-medium">not</span> drive higher day demand{expDay ? ` (confirmed experimentally: day lift ${formatPct(expDay.lift_pct ?? 0, 2, true)}, p = ${expDay.p_value.toFixed(3)})` : ''}.
          </p>
        </div>
      </div>

      {/* Cohort Retention Matrix */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">Weekly Night Cohort Retention Matrix (% Active)</h3>
          <p className="text-xs text-slate-400">
            Percentage of each cohort (grouped by week of first night order) returning for another night order in subsequent weeks
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-separate border-spacing-1">
            <thead>
              <tr className="text-slate-400">
                <th className="py-1.5 px-2 text-left font-medium">Cohort</th>
                <th className="py-1.5 px-2 text-right font-medium">Size</th>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((off) => (
                  <th key={off} className="py-1.5 px-2 text-center font-medium font-mono">
                    +{off}w
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohort_matrix.map((row) => (
                <tr key={row.cohort_week}>
                  <td className="py-2 px-2 font-mono font-medium text-white whitespace-nowrap">{row.cohort_week}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">{formatNum(row.cohort_size)}</td>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((off) => {
                    const cell = row.retention.find((r) => r.offset === off);
                    if (!cell) {
                      return <td key={off} className="py-2 px-2 bg-[#080D1A]/60 rounded" />;
                    }
                    return (
                      <td
                        key={off}
                        className="py-2 px-2 text-center font-mono tabular-nums text-slate-100 rounded"
                        style={{ backgroundColor: heatBg(cell.pct) }}
                        title={`${cell.customers} of ${row.cohort_size} returned in ${cell.week}`}
                      >
                        {cell.pct.toFixed(1)}%
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Segment Breakdown Table */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">Customer Segment Comparison (Observational — Non-Causal)</h3>
          <p className="text-xs text-slate-400">All 42,000 registered customers · Post-launch window is 28 Sep – 22 Nov 2026 IST</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-2 text-left font-medium">Segment</th>
                <th className="py-2.5 px-2 text-right font-medium">Customers</th>
                <th className="py-2.5 px-2 text-right font-medium">Pre Day Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Post Day Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Post Night Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Post Total GMV</th>
                <th className="py-2.5 px-2 text-right font-medium">Active Day Wks</th>
                <th className="py-2.5 px-2 text-right font-medium">Day Repeat %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {segments.map((s) => (
                <tr key={s.segment} className="hover:bg-slate-800/30">
                  <td className="py-3 px-2 font-medium text-white whitespace-nowrap">{s.segment}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-300">{formatNum(s.customers)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-400">{s.pre_day_orders_per_cust.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-200">{s.post_day_orders_per_cust.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-violet-300">{s.post_night_orders_per_cust.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-100">{formatINR(s.post_total_gmv_per_cust, 0)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-300">{s.post_active_day_weeks.toFixed(2)}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-300">{formatPct(s.day_repeat_rate_pct, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

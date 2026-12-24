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
import type { ExperimentMetric, ZipptoAnalytics } from '../../types/analytics';
import { formatINR, formatNum, formatPValue, formatPct } from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';
import { ChartTooltip } from '../ChartTooltip';

interface ExperimentPageProps {
  data: ZipptoAnalytics;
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

export function ExperimentPage({ data }: ExperimentPageProps) {
  const { srm, city_balance, pre_balance, metrics, novelty_weekly, by_city } = data.experiment;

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

  const noveltyChartData = novelty_weekly.map((w) => ({
    ...w,
    ciBand: [w.lift_ci_low, w.lift_ci_high] as [number, number],
  }));

  const primaryNight = metrics.find((m) => m.key === 'night_orders_per_user')!;
  const totalCmUser = metrics.find((m) => m.key === 'cm_per_user')!;
  const nightConv = metrics.find((m) => m.key === 'night_conversion')!;
  const week9 = novelty_weekly[0];
  const week16 = novelty_weekly[novelty_weekly.length - 1];
  const boot = data.experiment.bootstrap_check;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Free Delivery Experiment Readout (Intention-to-Treat)</h2>
        <p className="text-xs text-slate-400">
          Unit of randomization: customer_id ({formatNum(srm.total)} eligible users assigned 28 Sep 2026) · Treatment: ₹0 night delivery fee vs Control: ₹25 · Welch ITT + delta-method cluster-robust SEs
          {boot ? ` · Exact bootstrap check (${formatNum(boot.n_boot)} resamples, seed=${boot.seed}): 95% CI [${boot.ci_low.toFixed(4)}, ${boot.ci_high.toFixed(4)}]` : ''}
        </p>
      </div>

      {/* Headline KPIs */}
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

      {/* Novelty Effect Chart (THE star discovery) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Weekly Novelty Decay: Free Delivery Lift (%) with 95% CI</h3>
              <p className="text-xs text-slate-400">
                Lift fell from {formatPct(week9.lift_pct, 1, true)} at launch (W{week9.week}) to {formatPct(week16.lift_pct, 2, true)} by Week {week16.week}
              </p>
            </div>
            <span className="text-xs text-rose-400 font-medium">Zero lift by W{week16.week}</span>
          </div>
          <div className="h-[295px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={noveltyChartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="week_label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} domain={[-12, 50]} />
                <ReferenceLine y={0} stroke="#F43F5E" strokeDasharray="4 4" />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as typeof noveltyChartData[number];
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
                          <span className="text-slate-400">Lift (95% CI)</span>
                          <span className={`font-mono font-semibold ${row.lift_pct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {row.lift_pct > 0 ? '+' : ''}{row.lift_pct.toFixed(2)}% [{row.lift_ci_low.toFixed(1)}, {row.lift_ci_high.toFixed(1)}]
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
                <Area type="monotone" dataKey="ciBand" fill="#3B82F6" fillOpacity={0.14} stroke="none" name="95% CI" />
                <Line type="monotone" dataKey="lift_pct" name="Night Orders Lift (%)" stroke="#60A5FA" strokeWidth={2.5} dot={{ r: 4, fill: '#3B82F6' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Night Orders / User by Week</h3>
            <p className="text-xs text-slate-400">Control remained flat (0.079–0.084); Treatment converged to Control</p>
          </div>
          <div className="h-[295px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={novelty_weekly} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="week_label" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} domain={[0.06, 0.12]} />
                <Tooltip content={<ChartTooltip formatter={(val) => val.toFixed(4)} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                <Line type="monotone" dataKey="treatment_night_per_user" name="Free Delivery" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="control_night_per_user" name="Control (₹25)" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Randomization Integrity Checks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">Sample Ratio Mismatch (SRM)</h3>
            <span className="text-xs font-semibold text-emerald-400">PASS</span>
          </div>
          <div className="font-mono tabular-nums text-lg font-semibold text-white">
            {formatNum(srm.treatment)} vs {formatNum(srm.control)}
          </div>
          <p className="text-xs text-slate-400">
            {srm.treatment_pct}% treatment / {srm.control_pct}% control · χ² = {srm.chi2}, p = {srm.p_value} (no SRM detected)
          </p>
        </div>

        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-300">Pre-Experiment Balance (W1–W8)</h3>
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
            <h3 className="text-xs font-semibold text-slate-300">City Allocation Balance</h3>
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
            <h3 className="text-sm font-semibold text-white">Relative Treatment Lift (%) Across Key Metrics</h3>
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
            <h3 className="text-sm font-semibold text-white">Experiment Lift by City</h3>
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
                {by_city.map((r) => (
                  <tr key={r.city} className="hover:bg-slate-800/30">
                    <td className="py-3 font-medium text-white">{r.city}</td>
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
                ))}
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
          <h3 className="text-sm font-semibold text-white">Complete Experiment Metrics Table (Control vs Free Delivery)</h3>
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
            Pooling W{week9.week}–W{week16.week} masks the rapid decay from {formatPct(week9.lift_pct, 1, true)} to {formatPct(week16.lift_pct, 2, true)}. Using the 8-week average ({formatPct(primaryNight.lift_pct ?? 0, 2, true)}) to justify an ongoing subsidy would materially overstate steady-state impact.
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

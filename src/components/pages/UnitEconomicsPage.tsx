import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';
import type { CubeRow, FilterState, ZipptoAnalytics } from '../../types/analytics';
import {
  CITIES,
  HOUR_BANDS,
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

interface UnitEconomicsPageProps {
  data: ZipptoAnalytics;
  filters: FilterState;
  filteredRows: CubeRow[];
  onResetFilters?: () => void;
}

export function UnitEconomicsPage({ data, filters, filteredRows, onResetFilters }: UnitEconomicsPageProps) {
  const [refundAdjusted, setRefundAdjusted] = useState(false);
  const [storeSort, setStoreSort] = useState<'cm_asc' | 'orders_desc' | 'city'>('cm_asc');

  const agg = useMemo(() => summarize(filteredRows), [filteredRows]);

  // Waterfall per order (GMV -> Discounts -> Gross Margin Rev -> +Delivery Fee -> Net Revenue -> -Rider -> -Pkg -> -Store Night -> CM)
  const waterfallData = useMemo(() => {
    const n = agg.orders || 1;
    const gmvPo = agg.gmv / n;
    const discPo = agg.discounts / n;
    const goodsNetPo = gmvPo - discPo;
    const goodsMarginPo = goodsNetPo * 0.22;
    const feePo = agg.deliveryFees / n;
    const netRevPo = agg.netRevenue / n;
    const refundDragPo = refundAdjusted ? (agg.refunds * 0.22) / n : 0;
    const effRevPo = netRevPo - refundDragPo;
    const riderPo = agg.riderCost / n;
    const pkgPo = agg.pkgCost / n;
    const storePo = agg.storeNightCost / n;
    const cmPo = effRevPo - riderPo - pkgPo - storePo;

    // Floating bar encoding: [base, end]
    const steps: Array<{ label: string; delta: number; range: [number, number]; fill: string }> = [
      { label: '22% Margin\n(GMV−Disc)', delta: goodsMarginPo, range: [0, goodsMarginPo], fill: '#3B82F6' },
      { label: '+ Delivery\nFee', delta: feePo, range: [goodsMarginPo, goodsMarginPo + feePo], fill: '#60A5FA' },
    ];
    let cur = netRevPo;
    if (refundAdjusted) {
      steps.push({
        label: '− Refund\nMargin Loss',
        delta: -refundDragPo,
        range: [cur - refundDragPo, cur],
        fill: '#F59E0B',
      });
      cur -= refundDragPo;
    }
    steps.push({ label: '− Rider\nCost', delta: -riderPo, range: [cur - riderPo, cur], fill: '#F43F5E' });
    cur -= riderPo;
    steps.push({ label: '− Packaging\n(₹7)', delta: -pkgPo, range: [cur - pkgPo, cur], fill: '#FB7185' });
    cur -= pkgPo;
    if (storePo > 0.01) {
      steps.push({
        label: '− Store\nNight Cost',
        delta: -storePo,
        range: [Math.min(cur - storePo, cur), Math.max(cur - storePo, cur)],
        fill: '#E11D48',
      });
      cur -= storePo;
    }
    steps.push({
      label: 'Contribution\nMargin',
      delta: cmPo,
      range: [Math.min(0, cmPo), Math.max(0, cmPo)],
      fill: cmPo >= 0 ? '#10B981' : '#F43F5E',
    });

    return {
      steps,
      gmvPo,
      discPo,
      netRevPo,
      effRevPo,
      riderPo,
      pkgPo,
      storePo,
      cmPo,
      refundDragPo,
    };
  }, [agg, refundAdjusted]);

  // City x Experiment Arm night profitability flip table (since launch)
  const cityArmNight = useMemo(() => {
    return CITIES.map((city) => {
      const ctrlRows = data.cube.filter(
        (r) => r.w >= 9 && r.n === 1 && r.c === city && r.eg === 'control'
      );
      const trtRows = data.cube.filter(
        (r) => r.w >= 9 && r.n === 1 && r.c === city && r.eg === 'free_delivery'
      );
      const ctrl = summarize(ctrlRows);
      const trt = summarize(trtRows);
      const avgCtrlFee = ctrl.orders > 0 ? ctrl.deliveryFees / ctrl.orders : 25;
      const waivedFee = Math.max(0, trt.orders * avgCtrlFee - trt.deliveryFees);
      const totalOrders = ctrl.orders + trt.orders;
      const currentCm = ctrl.cm + trt.cm;
      const restoredCm = currentCm + waivedFee;
      const be = data.city_breakeven.find((b) => b.city === city);
      return {
        city,
        orders: totalOrders,
        ordersPerSN: be?.avg_orders_per_store_night ?? 0,
        ctrlCmPo: ctrl.cmPerOrder,
        trtCmPo: trt.cmPerOrder,
        currentCmPo: totalOrders > 0 ? currentCm / totalOrders : 0,
        currentCm,
        restoredCm,
        restoredCmPo: totalOrders > 0 ? restoredCm / totalOrders : 0,
        beCurrent: be?.breakeven_orders_per_store_night ?? 0,
        beFullFee: 2300 / ((ctrl.netRevenue - ctrl.riderCost - ctrl.pkgCost) / (ctrl.orders || 1)),
      };
    });
  }, [data.cube, data.city_breakeven]);

  // Hour band P&L table respecting city/period/expGroup
  const hourBandTable = useMemo(() => {
    return HOUR_BANDS.map((hb) => {
      const rows = data.cube.filter((r) => {
        if (r.hb !== hb) return false;
        if (filters.city !== 'all' && r.c !== filters.city) return false;
        if (!matchesPeriod(r.w, filters.period)) return false;
        if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
        return true;
      });
      const s = summarize(rows);
      return { band: hb, ...s };
    });
  }, [data.cube, filters.city, filters.period, filters.expGroup]);

  const sortedStores = useMemo(() => {
    const list = data.store_night_summary.filter(
      (st) => filters.city === 'all' || st.city === filters.city
    );
    if (storeSort === 'cm_asc') list.sort((a, b) => a.cm_per_order - b.cm_per_order);
    else if (storeSort === 'orders_desc') list.sort((a, b) => b.night_orders - a.night_orders);
    else list.sort((a, b) => a.city.localeCompare(b.city) || a.store_id.localeCompare(b.store_id));
    return list;
  }, [data.store_night_summary, storeSort, filters.city]);

  return (
    <div className="space-y-6">
      {/* Header row with Refund Sensitivity toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">Unit Economics &amp; Cost-Sheet Reconciliation</h2>
          <p className="text-xs text-slate-400">
            <span className="text-slate-200 font-medium">Primary (cost_sheet.json):</span> Net revenue = 22% × (GMV − discount) + delivery fee · CM = Net rev − rider (₹34–₹58) − ₹7 pkg − ₹2,300/store-night
          </p>
          <p className="text-[11px] text-slate-500">
            <span className="text-amber-300/90 font-medium">Sensitivity toggle:</span> Refund-adjusted CM deducts 22% margin loss on linked refunded GMV (22% × (GMV − refunds − discount) + fee)
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#0E1629] border border-slate-800 rounded-lg">
          <button
            onClick={() => setRefundAdjusted(false)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              !refundAdjusted ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Official Cost Sheet
          </button>
          <button
            onClick={() => setRefundAdjusted(true)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              refundAdjusted ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Refund-Adjusted Sensitivity
          </button>
        </div>
      </div>

      {/* Empty State guard */}
      {agg.orders === 0 ? (
        <EmptyState
          title="No delivered orders in this slice"
          description="Select a different city, week, hour band, or experiment group to inspect the GMV-to-contribution-margin waterfall."
          actionLabel={onResetFilters ? 'Reset Filters' : undefined}
          onAction={onResetFilters}
        />
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard label="Total GMV" value={formatINRCompact(agg.gmv)} subtext={`AOV ${formatINR(agg.aov, 2)}`} />
        <KpiCard
          label={refundAdjusted ? 'Adj. Net Revenue' : 'Net Revenue'}
          value={formatINRCompact(refundAdjusted ? agg.netRevenue - 0.22 * agg.refunds : agg.netRevenue)}
          subtext={`${formatINR(waterfallData.effRevPo, 2)} / order${refundAdjusted ? ' (excl. 22% refund loss)' : ''}`}
          tone="accent"
        />
        <KpiCard label="Rider + Packaging" value={formatINRCompact(agg.riderCost + agg.pkgCost)} subtext={`${formatINR(waterfallData.riderPo + waterfallData.pkgPo, 2)} / order`} />
        <KpiCard
          label="Night Store Fixed"
          value={formatINRCompact(agg.storeNightCost)}
          subtext={`${formatINR(waterfallData.storePo, 2)} / order · ${data.meta.zero_order_store_nights} empty nights`}
        />
        <KpiCard
          label="Contribution Margin"
          value={formatINR(waterfallData.cmPo, 2, true)}
          subtext={`Total ${formatINRCompact(refundAdjusted ? agg.cmRefundAdj : agg.cm, true)}`}
          tone={waterfallData.cmPo >= 0 ? 'positive' : 'negative'}
        />
      </div>

      {/* Waterfall + City x Arm Profitability Flip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Per-Order Contribution Margin Waterfall (₹)</h3>
            <p className="text-xs text-slate-400">
              Filtered selection · GMV {formatINR(waterfallData.gmvPo, 2)} − Discount {formatINR(waterfallData.discPo, 2)} → {formatINR(waterfallData.cmPo, 2, true)} CM/order
            </p>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData.steps} margin={{ top: 12, right: 12, left: 0, bottom: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#64748B"
                  fontSize={10}
                  interval={0}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => v.split('\n')[0]}
                />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                <ReferenceLine y={0} stroke="#64748B" strokeWidth={1.5} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as { label: string; delta: number };
                    return (
                      <div className="bg-[#0B1224] border border-slate-700 rounded-lg px-3 py-2 text-xs shadow-xl">
                        <div className="font-medium text-white mb-1">{item.label.replace('\n', ' ')}</div>
                        <div className="font-mono tabular-nums text-slate-200">{formatINR(item.delta, 2, true)} / order</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="range" radius={[4, 4, 4, 4]} maxBarSize={48}>
                  {waterfallData.steps.map((s) => (
                    <Cell key={s.label} fill={s.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">Night Profitability Flip: Restoring the ₹25 Delivery Fee</h3>
            <p className="text-xs text-slate-400">
              Full-dataset post-launch night orders · Control arm already proves positive margin in Bengaluru &amp; Mumbai
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 text-left font-medium">City</th>
                  <th className="py-2.5 text-right font-medium">Ord / Store-Night</th>
                  <th className="py-2.5 text-right font-medium">Free-Del CM</th>
                  <th className="py-2.5 text-right font-medium">Control (₹25)</th>
                  <th className="py-2.5 text-right font-medium">Full-Fee 8-Wk CM*</th>
                  <th className="py-2.5 text-right font-medium">BE Density</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {cityArmNight.map((row) => (
                  <tr key={row.city} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 font-medium text-white">{row.city}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-300">{row.ordersPerSN.toFixed(1)}</td>
                    <td className="py-3 text-right font-mono tabular-nums text-rose-400">{formatINR(row.trtCmPo, 2, true)}</td>
                    <td className={`py-3 text-right font-mono tabular-nums font-medium ${row.ctrlCmPo >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatINR(row.ctrlCmPo, 2, true)}
                    </td>
                    <td className={`py-3 text-right font-mono tabular-nums font-medium ${row.restoredCm >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {formatINRCompact(row.restoredCm, true)}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-400">{row.beFullFee.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
            *Lower-bound projection assumes constant volume after reverting free delivery. Validated in W{data.experiment.novelty_weekly[data.experiment.novelty_weekly.length - 1]?.week ?? 16} where free-delivery lift had already converged to {formatPct(data.experiment.novelty_weekly[data.experiment.novelty_weekly.length - 1]?.lift_pct ?? 0, 2, true)}.
            BE Density = orders per store-night required to break even on {formatINR(data.meta.cost_sheet.night_store_cost_per_store_per_night_inr, 0)} fixed store cost at ₹25 delivery fee.
          </p>
        </div>
      </div>

      {/* Hour-Band Breakdown Table */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">Contribution Margin Build-Up by Hour Band</h3>
          <p className="text-xs text-slate-400">Respects active City, Period, and Experiment filters · Night window is 00:00–03:59 IST</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-2 text-left font-medium">Hour Band</th>
                <th className="py-2.5 px-2 text-right font-medium">Orders</th>
                <th className="py-2.5 px-2 text-right font-medium">AOV (GMV)</th>
                <th className="py-2.5 px-2 text-right font-medium">Net Rev / Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Rider / Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Pkg / Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">Store / Ord</th>
                <th className="py-2.5 px-2 text-right font-medium">CM / Order</th>
                <th className="py-2.5 px-2 text-right font-medium">Total CM</th>
                <th className="py-2.5 px-2 text-right font-medium">CM % GMV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {hourBandTable.map((row) => {
                const n = row.orders || 1;
                const isNight = row.band.startsWith('00-04');
                const cmPo = refundAdjusted ? row.cmRefundAdjPerOrder : row.cmPerOrder;
                const cmTot = refundAdjusted ? row.cmRefundAdj : row.cm;
                return (
                  <tr key={row.band} className={isNight ? 'bg-violet-500/5 hover:bg-violet-500/10' : 'hover:bg-slate-800/30'}>
                    <td className="py-2.5 px-2 font-medium text-white whitespace-nowrap">{row.band}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{formatNum(row.orders)}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-300">{row.orders ? formatINR(row.aov, 2) : '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-200">{row.orders ? formatINR(row.netRevenue / n, 2) : '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">{row.orders ? formatINR(row.riderCost / n, 2) : '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">{row.orders ? formatINR(row.pkgCost / n, 2) : '—'}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">{row.orders ? formatINR(row.storeNightCost / n, 2) : '—'}</td>
                    <td className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${row.orders === 0 ? 'text-slate-500' : cmPo >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.orders ? formatINR(cmPo, 2, true) : '—'}
                    </td>
                    <td className={`py-2.5 px-2 text-right font-mono tabular-nums ${row.orders === 0 ? 'text-slate-500' : cmTot >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {row.orders ? formatINRCompact(cmTot, true) : '—'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400">
                      {row.orders ? formatPct((cmTot / row.gmv) * 100, 1, true) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Store-Night Drill-Down (all 16 night-enabled stores) */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Store-Level Night Drill-Down ({sortedStores.length} {filters.city === 'all' ? 'Night-Enabled Dark Stores' : `${filters.city} Dark Stores`})
            </h3>
            <p className="text-xs text-slate-400">
              W9–W16 · all experiment groups · {sortedStores.length * data.meta.post_launch_nights} store-nights · {sortedStores.reduce((s, x) => s + x.zero_order_nights, 0)} zero-order store-nights · Fixed {formatINR(data.meta.post_launch_nights * data.meta.cost_sheet.night_store_cost_per_store_per_night_inr, 0)}/store over 8 weeks
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#080D1A] border border-slate-800 rounded-lg">
            {([
              ['cm_asc', 'Worst CM First'],
              ['orders_desc', 'Highest Volume'],
              ['city', 'By City'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStoreSort(key)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                  storeSort === key ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 px-2 text-left font-medium">Store ID</th>
                <th className="py-2 px-2 text-left font-medium">City</th>
                <th className="py-2 px-2 text-right font-medium">Night Orders</th>
                <th className="py-2 px-2 text-right font-medium">Avg / Night</th>
                <th className="py-2 px-2 text-right font-medium">Zero Nights</th>
                <th className="py-2 px-2 text-right font-medium">Var Margin / Ord</th>
                <th className="py-2 px-2 text-right font-medium">BE Ord / Night</th>
                <th className="py-2 px-2 text-right font-medium">CM / Order</th>
                <th className="py-2 px-2 text-right font-medium">8-Wk Total CM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {sortedStores.map((st) => (
                <tr key={st.store_id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2 px-2 font-mono text-blue-300">{st.store_id}</td>
                  <td className="py-2 px-2 text-slate-300">{st.city}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{formatNum(st.night_orders)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-300">{st.avg_orders_per_night.toFixed(1)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-500">{st.zero_order_nights}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-200">{formatINR(st.var_margin_per_order, 2, true)}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-400">{st.breakeven_orders_per_night?.toFixed(1) ?? '—'}</td>
                  <td className={`py-2 px-2 text-right font-mono tabular-nums font-semibold ${st.cm_per_order >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatINR(st.cm_per_order, 2, true)}
                  </td>
                  <td className={`py-2 px-2 text-right font-mono tabular-nums ${st.total_cm >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {formatINR(st.total_cm, 0, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

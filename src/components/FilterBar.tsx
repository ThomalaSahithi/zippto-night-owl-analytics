import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { BandFilter, CityFilter, ExpFilter, FilterState, PeriodFilter } from '../types/analytics';
import { CITIES, HOUR_BANDS, WEEK_LABELS, formatNum } from '../utils/dataEngine';

interface FilterBarProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  filteredOrders: number;
  countLabel?: string;
  note?: string;
  showBand?: boolean;
  showExpGroup?: boolean;
  showPreLaunch?: boolean;
  periodLabel?: string;
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  filteredOrders,
  countLabel = 'delivered orders',
  note,
  showBand = true,
  showExpGroup = true,
  showPreLaunch = true,
  periodLabel = 'Since Launch (W9–W16)',
}: FilterBarProps) {
  const isDirty =
    filters.city !== 'all' ||
    filters.period !== 'post_launch' ||
    (showBand && filters.band !== 'all') ||
    (showExpGroup && filters.expGroup !== 'all');

  return (
    <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl px-4 py-3 flex flex-col gap-2 no-print">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400" />
            <span>Filters</span>
          </div>

          <select
            aria-label="Filter by city"
            value={filters.city}
            onChange={(e) => onChange({ ...filters, city: e.target.value as CityFilter })}
            className="h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
          >
            <option value="all">All 4 Cities</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by period or week"
            value={filters.period}
            onChange={(e) => onChange({ ...filters, period: e.target.value as PeriodFilter })}
            className="h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
          >
            <option value="post_launch">{periodLabel}</option>
            {showPreLaunch && <option value="all_16w">All 16 Weeks (W1–W16)</option>}
            {showPreLaunch && <option value="pre_launch">Pre-Launch (W1–W8)</option>}
            <optgroup label="Individual Weeks (Post-Launch)">
              {[9, 10, 11, 12, 13, 14, 15, 16].map((w) => (
                <option key={w} value={`W${w}`}>
                  {WEEK_LABELS[w]}
                </option>
              ))}
            </optgroup>
          </select>

          {showBand && (
            <select
              aria-label="Filter by hour band"
              value={filters.band}
              onChange={(e) => onChange({ ...filters, band: e.target.value as BandFilter })}
              className="h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
            >
              <option value="all">All Hours (IST)</option>
              <option value="night">Night (00:00–04:00)</option>
              <option value="day">Day (04:00–24:00)</option>
              <optgroup label="4-Hour Bands (IST)">
                {HOUR_BANDS.map((hb) => (
                  <option key={hb} value={hb}>
                    {hb}
                  </option>
                ))}
              </optgroup>
            </select>
          )}

          {showExpGroup && (
            <select
              aria-label="Filter by experiment group"
              value={filters.expGroup}
              onChange={(e) => onChange({ ...filters, expGroup: e.target.value as ExpFilter })}
              className="h-9 px-3 rounded-lg bg-[#080D1A] border border-slate-700/80 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer"
            >
              <option value="all">All Experiment Groups</option>
              <option value="free_delivery">Free Delivery (₹0 fee)</option>
              <option value="control">Control (₹25 night fee)</option>
            </select>
          )}

          {isDirty && (
            <button
              onClick={onReset}
              className="h-9 px-3 rounded-lg border border-slate-700/80 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
          <span className="text-slate-100 font-semibold">{formatNum(filteredOrders)}</span> {countLabel}
        </div>
      </div>
      {note && <div className="text-[11px] text-slate-500 leading-relaxed">{note}</div>}
    </div>
  );
}

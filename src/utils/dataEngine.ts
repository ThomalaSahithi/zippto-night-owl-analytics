import type { AggregatedMetrics, CubeRow, FilterState, HourlyCubeRow } from '../types/analytics';

export const CITIES = ['Bengaluru', 'Mumbai', 'Gurugram', 'Hyderabad'] as const;
export const HOUR_BANDS = [
  '00-04 Night',
  '04-08 Early',
  '08-12 Morning',
  '12-16 Afternoon',
  '16-20 Evening',
  '20-24 Late Eve',
] as const;

export const WEEK_LABELS: Record<number, string> = {
  1: 'W1 (Aug 3)',
  2: 'W2 (Aug 10)',
  3: 'W3 (Aug 17)',
  4: 'W4 (Aug 24)',
  5: 'W5 (Aug 31)',
  6: 'W6 (Sep 7)',
  7: 'W7 (Sep 14)',
  8: 'W8 (Sep 21)',
  9: 'W9 (Sep 28)',
  10: 'W10 (Oct 5)',
  11: 'W11 (Oct 12)',
  12: 'W12 (Oct 19)',
  13: 'W13 (Oct 26)',
  14: 'W14 (Nov 2)',
  15: 'W15 (Nov 9)',
  16: 'W16 (Nov 16)',
};

export function formatNum(n: number, decimals = 0): string {
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatINR(n: number, decimals = 0, showSign = false): string {
  const sign = showSign ? (n > 0 ? '+' : n < 0 ? '-' : '') : n < 0 ? '-' : '';
  const abs = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${sign}₹${abs}`;
}

export function formatINRCompact(n: number, showSign = false): string {
  const sign = showSign ? (n > 0 ? '+' : n < 0 ? '-' : '') : n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e6) return `${sign}₹${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
}

export function formatPct(n: number, decimals = 2, showSign = false): string {
  const sign = showSign && n > 0 ? '+' : '';
  return `${sign}${n.toFixed(decimals)}%`;
}

export function formatPValue(p: number): string {
  if (p < 0.0001) return '< 0.0001';
  if (p < 0.001) return p.toFixed(4);
  return p.toFixed(3);
}

export function matchesPeriod(week: number, period: string): boolean {
  if (period === 'post_launch') return week >= 9;
  if (period === 'pre_launch') return week < 9;
  if (period === 'all_16w') return true;
  if (period.startsWith('W')) return week === parseInt(period.slice(1), 10);
  return true;
}

export function filterCube(cube: CubeRow[], filters: FilterState): CubeRow[] {
  return cube.filter((r) => {
    if (filters.city !== 'all' && r.c !== filters.city) return false;
    if (!matchesPeriod(r.w, filters.period)) return false;
    if (filters.band === 'night' && r.n !== 1) return false;
    if (filters.band === 'day' && r.n !== 0) return false;
    if (
      filters.band !== 'all' &&
      filters.band !== 'night' &&
      filters.band !== 'day' &&
      r.hb !== filters.band
    ) {
      return false;
    }
    if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
    return true;
  });
}

export function filterHourlyCube(rows: HourlyCubeRow[], filters: FilterState): HourlyCubeRow[] {
  return rows.filter((r) => {
    if (!matchesPeriod(r.w, filters.period)) return false;
    if (filters.city !== 'all' && r.c !== filters.city) return false;
    if (filters.band === 'night' && r.n !== 1) return false;
    if (filters.band === 'day' && r.n !== 0) return false;
    if (
      filters.band !== 'all' &&
      filters.band !== 'night' &&
      filters.band !== 'day'
    ) {
      const bandStart = parseInt(filters.band.slice(0, 2), 10);
      if (r.h < bandStart || r.h >= bandStart + 4) return false;
    }
    if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
    return true;
  });
}

export function filterDailyCube(
  rows: Array<{ d: string; w: number; c: string; eg: string; day: number; night: number }>,
  filters: FilterState
) {
  return rows.filter((r) => {
    if (!matchesPeriod(r.w, filters.period)) return false;
    if (filters.city !== 'all' && r.c !== filters.city) return false;
    if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
    return true;
  });
}

export function summarize(rows: CubeRow[]): AggregatedMetrics {
  let orders = 0;
  let onTime = 0;
  let gmv = 0;
  let refunds = 0;
  let discounts = 0;
  let deliveryFees = 0;
  let netRevenue = 0;
  let riderCost = 0;
  let pkgCost = 0;
  let storeNightCost = 0;
  let refundCount = 0;
  let dminSum = 0;
  let cm = 0;

  for (const r of rows) {
    orders += r.o;
    onTime += r.ot;
    gmv += r.gmv;
    refunds += r.ref;
    discounts += r.disc;
    deliveryFees += r.fee;
    netRevenue += r.rev;
    riderCost += r.rid;
    pkgCost += r.pkg;
    storeNightCost += r.st;
    refundCount += r.rcnt;
    dminSum += r.dmin;
    cm += r.cm;
  }

  const netGmv = gmv - refunds;
  const cmRefundAdj = cm - 0.22 * refunds;

  return {
    orders,
    onTime,
    onTimePct: orders > 0 ? (onTime / orders) * 100 : 0,
    avgMinutes: orders > 0 ? dminSum / orders : 0,
    gmv,
    netGmv,
    refunds,
    refundRatePct: gmv > 0 ? (refunds / gmv) * 100 : 0,
    refundCount,
    discounts,
    deliveryFees,
    netRevenue,
    riderCost,
    pkgCost,
    storeNightCost,
    cm,
    cmPerOrder: orders > 0 ? cm / orders : 0,
    cmMarginPct: gmv > 0 ? (cm / gmv) * 100 : 0,
    aov: orders > 0 ? gmv / orders : 0,
    cmRefundAdj,
    cmRefundAdjPerOrder: orders > 0 ? cmRefundAdj / orders : 0,
  };
}

export function describeFilters(filters: FilterState): string {
  const parts: string[] = [];
  parts.push(filters.city === 'all' ? 'All 4 cities' : filters.city);
  if (filters.period === 'post_launch') parts.push('Since launch (W9–W16)');
  else if (filters.period === 'pre_launch') parts.push('Pre-launch (W1–W8)');
  else if (filters.period === 'all_16w') parts.push('All 16 weeks (W1–W16)');
  else parts.push(WEEK_LABELS[parseInt(filters.period.slice(1), 10)] ?? filters.period);

  if (filters.band === 'night') parts.push('Night (00:00–04:00 IST)');
  else if (filters.band === 'day') parts.push('Day (04:00–24:00 IST)');
  else if (filters.band !== 'all') parts.push(filters.band);
  else parts.push('All hours');

  if (filters.expGroup === 'free_delivery') parts.push('Free Delivery arm');
  else if (filters.expGroup === 'control') parts.push('Control arm');
  else parts.push('All experiment groups');

  return parts.join(' · ');
}

export function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

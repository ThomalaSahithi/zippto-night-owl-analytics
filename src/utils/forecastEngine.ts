import type { CityFilter, DailyCubeRow, ZipptoAnalytics } from '../types/analytics';

export type ForecastResult = ZipptoAnalytics['forecast'] & {
  city: CityFilter;
  train_start: string;
  train_end: string;
  train_days: number;
  used_official: boolean;
  validation_available: boolean;
  validation_note: string | null;
  history_note: string | null;
  recent_2w_avg: number;
};

const DOW_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const LAUNCH_ISO = '2026-09-28';
const LAST_ACTUAL_ISO = '2026-11-22';
const START_ISO = '2026-08-03';

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toIsoUtc(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

function addDays(dt: Date, days: number): Date {
  const copy = new Date(dt.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function daysBetween(startIso: string, endIso: string): number {
  return Math.round((parseIsoUtc(endIso).getTime() - parseIsoUtc(startIso).getTime()) / 86_400_000);
}

/** Monday=0 .. Sunday=6 to match Python date.weekday(). */
function weekdayMon0(dt: Date): number {
  return (dt.getUTCDay() + 6) % 7;
}

function weekNumFor(dt: Date): number {
  const diff = Math.round((dt.getTime() - parseIsoUtc(START_ISO).getTime()) / 86_400_000);
  return Math.floor(diff / 7) + 1;
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    }
    if (Math.abs(M[piv][col]) < 1e-10) return null;
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = s / M[r][r];
  }
  return x;
}

function matInv(A: number[][]): number[][] | null {
  const n = A.length;
  const aug = A.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
    }
    if (Math.abs(aug[piv][col]) < 1e-10) return null;
    [aug[col], aug[piv]] = [aug[piv], aug[col]];
    const div = aug[col][col];
    for (let c = 0; c < 2 * n; c++) aug[col][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r !== col) {
        const f = aug[r][col];
        for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[col][c];
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

function designRow(t: number, dow: number): number[] {
  return [1, t, ...Array.from({ length: 6 }, (_, i) => (dow === i + 1 ? 1 : 0))];
}

function fitTrendDow(ys: number[], ts: number[], dows: number[]) {
  const p = 8;
  const X = ts.map((t, i) => designRow(t, dows[i]));
  const XtX = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (_, b) => X.reduce((s, row) => s + row[a] * row[b], 0))
  );
  const Xty = Array.from({ length: p }, (_, a) =>
    X.reduce((s, row, i) => s + row[a] * ys[i], 0)
  );
  const beta = solveLinearSystem(XtX, Xty);
  const XtXInv = matInv(XtX);
  if (!beta || !XtXInv) return null;
  const preds = X.map((row) => row.reduce((s, v, a) => s + v * beta[a], 0));
  const resids = ys.map((y, i) => y - preds[i]);
  const dof = Math.max(X.length - p, 1);
  const sigma2 = resids.reduce((s, r) => s + r * r, 0) / dof;
  return { beta, sigma: Math.sqrt(sigma2), XtXInv, preds };
}

function predictTrendDow(
  beta: number[],
  sigma: number,
  XtXInv: number[][],
  t: number,
  dow: number
) {
  const x = designRow(t, dow);
  const yhat = x.reduce((s, v, a) => s + v * beta[a], 0);
  let lev = 0;
  for (let a = 0; a < 8; a++) {
    for (let b = 0; b < 8; b++) {
      lev += x[a] * XtXInv[a][b] * x[b];
    }
  }
  const sePred = sigma * Math.sqrt(Math.max(1 + lev, 0));
  return { yhat, sePred };
}

export function getCityDailyNightSeries(
  dailyCube: DailyCubeRow[],
  city: CityFilter,
  startIso = LAUNCH_ISO,
  endIso = LAST_ACTUAL_ISO
): Array<{ date: string; dow: number; dowName: string; week: number; actual: number }> {
  const counts = new Map<string, number>();
  for (const r of dailyCube) {
    if (r.d < startIso || r.d > endIso) continue;
    if (city !== 'all' && r.c !== city) continue;
    counts.set(r.d, (counts.get(r.d) ?? 0) + r.night);
  }
  const out: Array<{ date: string; dow: number; dowName: string; week: number; actual: number }> = [];
  const totalDays = daysBetween(startIso, endIso);
  const startDt = parseIsoUtc(startIso);
  for (let i = 0; i <= totalDays; i++) {
    const dt = addDays(startDt, i);
    const iso = toIsoUtc(dt);
    const dow = weekdayMon0(dt);
    out.push({
      date: iso,
      dow,
      dowName: DOW_NAMES[dow],
      week: weekNumFor(dt),
      actual: counts.get(iso) ?? 0,
    });
  }
  return out;
}

export function computeCityForecast(
  dailyCube: DailyCubeRow[],
  officialForecast: ZipptoAnalytics['forecast'],
  city: CityFilter,
  requestedStart = LAUNCH_ISO,
  requestedEnd = LAST_ACTUAL_ISO
): ForecastResult {
  const clampedStart = requestedStart < LAUNCH_ISO ? LAUNCH_ISO : requestedStart > LAST_ACTUAL_ISO ? LAUNCH_ISO : requestedStart;
  const clampedEnd = requestedEnd > LAST_ACTUAL_ISO ? LAST_ACTUAL_ISO : requestedEnd < LAUNCH_ISO ? LAST_ACTUAL_ISO : requestedEnd;
  const validRange = clampedStart <= clampedEnd;
  const rangeStart = validRange ? clampedStart : LAUNCH_ISO;
  const rangeEnd = validRange ? clampedEnd : LAST_ACTUAL_ISO;
  const rangeDays = daysBetween(rangeStart, rangeEnd) + 1;

  // Exact official object when viewing full dataset (all 4 cities, full 56-day post-launch history)
  if (city === 'all' && rangeStart === LAUNCH_ISO && rangeEnd === LAST_ACTUAL_ISO) {
    const recent2w = officialForecast.weekly
      .filter((w) => !w.is_forecast)
      .slice(-2)
      .reduce((s, w) => s + (w.actual ?? 0), 0) / 2;
    return {
      ...officialForecast,
      city,
      train_start: LAUNCH_ISO,
      train_end: LAST_ACTUAL_ISO,
      train_days: 56,
      used_official: true,
      validation_available: true,
      validation_note: null,
      history_note: null,
      recent_2w_avg: Math.round(recent2w),
    };
  }

  // Require at least 14 days to fit the 8-parameter OLS trend + DOW model; otherwise keep full 56-day city fit
  let fitStart = rangeStart;
  let fitEnd = rangeEnd;
  let historyNote: string | null = null;

  if (rangeDays < 14) {
    fitStart = LAUNCH_ISO;
    fitEnd = LAST_ACTUAL_ISO;
    historyNote = `Selected window (${rangeDays} day${rangeDays === 1 ? '' : 's'}) has fewer than 14 days, which is too short to reliably estimate an 8-parameter trend + day-of-week model. Forecast is fitted on all 56 post-launch nights for ${city === 'all' ? 'all 4 cities' : city}.`;
  }

  const fullSeries = getCityDailyNightSeries(dailyCube, city, fitStart, fitEnd);
  const fullWithT = fullSeries.map((x, i) => ({ ...x, t: i }));
  const fitFull = fitTrendDow(
    fullWithT.map((x) => x.actual),
    fullWithT.map((x) => x.t),
    fullWithT.map((x) => x.dow)
  );

  if (!fitFull) {
    // Fallback to official full-dataset series with transparent notice if singular
    const recent2w = officialForecast.weekly
      .filter((w) => !w.is_forecast)
      .slice(-2)
      .reduce((s, w) => s + (w.actual ?? 0), 0) / 2;
    return {
      ...officialForecast,
      city,
      train_start: LAUNCH_ISO,
      train_end: LAST_ACTUAL_ISO,
      train_days: 56,
      used_official: true,
      validation_available: true,
      validation_note: null,
      history_note: 'Selected date window did not span all 7 days of the week; showing full 56-day model instead.',
      recent_2w_avg: Math.round(recent2w),
    };
  }

  // Chronological holdout validation (14 days if >=28 days, 7 days if 21-27 days)
  const n = fullWithT.length;
  let validationAvailable = false;
  let validationNote: string | null = null;
  let valTrainWindow = '';
  let valTestWindow = '';
  let mae = 0;
  let rmse = 0;
  let mape = 0;
  let naiveMae = 0;
  let naiveMape = 0;
  const holdoutRows: Array<{ date: string; actual: number; predicted: number }> = [];

  const testLen = n >= 28 ? 14 : n >= 21 ? 7 : 0;
  if (testLen > 0) {
    const trainLen = n - testLen;
    const train = fullWithT.slice(0, trainLen);
    const test = fullWithT.slice(trainLen);
    const fitVal = fitTrendDow(
      train.map((x) => x.actual),
      train.map((x) => x.t),
      train.map((x) => x.dow)
    );
    if (fitVal) {
      validationAvailable = true;
      valTrainWindow = `W${train[0].week}–W${train[train.length - 1].week} (${trainLen} days: ${train[0].date.slice(5)} – ${train[train.length - 1].date.slice(5)})`;
      valTestWindow = `W${test[0].week}–W${test[test.length - 1].week} (${testLen} days: ${test[0].date.slice(5)} – ${test[test.length - 1].date.slice(5)})`;
      const errs: number[] = [];
      const absPct: number[] = [];
      const naiveErrs: number[] = [];
      const naiveAbsPct: number[] = [];
      test.forEach((x, idx) => {
        const { yhat } = predictTrendDow(fitVal.beta, fitVal.sigma, fitVal.XtXInv, x.t, x.dow);
        const err = x.actual - yhat;
        errs.push(err);
        if (x.actual > 0) absPct.push(Math.abs(err) / x.actual);
        const lag7 = fullWithT[trainLen + idx - 7]?.actual ?? x.actual;
        const nErr = x.actual - lag7;
        naiveErrs.push(nErr);
        if (x.actual > 0) naiveAbsPct.push(Math.abs(nErr) / x.actual);
        holdoutRows.push({ date: x.date, actual: x.actual, predicted: Number(yhat.toFixed(1)) });
      });
      mae = errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length;
      rmse = Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
      mape = absPct.length > 0 ? (100 * absPct.reduce((s, v) => s + v, 0)) / absPct.length : 0;
      naiveMae = naiveErrs.reduce((s, e) => s + Math.abs(e), 0) / naiveErrs.length;
      naiveMape = naiveAbsPct.length > 0 ? (100 * naiveAbsPct.reduce((s, v) => s + v, 0)) / naiveAbsPct.length : 0;
    } else {
      validationNote = 'Training split lacked full weekday coverage for holdout backtesting.';
    }
  } else {
    validationNote = `Window has ${n} days; at least 21 days are required for a chronological holdout backtest vs naive lag-7.`;
  }

  // Build daily actual + 28-day forecast immediately after fitEnd
  const daily: ZipptoAnalytics['forecast']['daily'] = fullWithT.map((x, i) => ({
    date: x.date,
    week: `W${x.week}`,
    dow: x.dowName,
    actual: x.actual,
    fitted: Number(fitFull.preds[i].toFixed(1)),
    is_forecast: false,
    forecast: null,
    lo80: null,
    hi80: null,
    lo95: null,
    hi95: null,
  }));

  const endDt = parseIsoUtc(fitEnd);
  const fcWeeklyMap = new Map<number, { pred: number; varSum: number; start: string }>();
  for (let step = 1; step <= 28; step++) {
    const t = n - 1 + step;
    const dt = addDays(endDt, step);
    const iso = toIsoUtc(dt);
    const dow = weekdayMon0(dt);
    const wk = weekNumFor(dt);
    const { yhat, sePred } = predictTrendDow(fitFull.beta, fitFull.sigma, fitFull.XtXInv, t, dow);
    const clampedY = Math.max(0, yhat);
    const prev = fcWeeklyMap.get(wk);
    if (prev) {
      prev.pred += clampedY;
      prev.varSum += sePred * sePred;
    } else {
      fcWeeklyMap.set(wk, { pred: clampedY, varSum: sePred * sePred, start: iso });
    }
    daily.push({
      date: iso,
      week: `W${wk}`,
      dow: DOW_NAMES[dow],
      actual: null,
      fitted: null,
      is_forecast: true,
      forecast: Number(clampedY.toFixed(1)),
      lo80: Number(Math.max(0, clampedY - 1.2816 * sePred).toFixed(1)),
      hi80: Number((clampedY + 1.2816 * sePred).toFixed(1)),
      lo95: Number(Math.max(0, clampedY - 1.96 * sePred).toFixed(1)),
      hi95: Number((clampedY + 1.96 * sePred).toFixed(1)),
    });
  }

  // Group actuals by week (only full weeks inside fit range, or partial flagged cleanly)
  const actualByWeek = new Map<number, { tot: number; count: number; start: string }>();
  for (const x of fullWithT) {
    const prev = actualByWeek.get(x.week);
    if (prev) {
      prev.tot += x.actual;
      prev.count += 1;
    } else {
      actualByWeek.set(x.week, { tot: x.actual, count: 1, start: x.date });
    }
  }

  const weekly: ZipptoAnalytics['forecast']['weekly'] = [];
  for (const [wk, info] of Array.from(actualByWeek.entries()).sort((a, b) => a[0] - b[0])) {
    if (info.count < 7) continue; // Only include full 7-day actual weeks on weekly chart
    weekly.push({
      week: `W${wk}`,
      label: `W${wk} (${info.start.slice(5)})`,
      is_forecast: false,
      actual: info.tot,
      forecast: null,
      lo80: null,
      hi80: null,
      lo95: null,
      hi95: null,
    });
  }
  const fcEntries = Array.from(fcWeeklyMap.entries()).sort((a, b) => a[0] - b[0]);
  for (const [wk, info] of fcEntries) {
    const seW = Math.sqrt(info.varSum);
    weekly.push({
      week: `W${wk}`,
      label: `W${wk} (${info.start.slice(5)})`,
      is_forecast: true,
      actual: null,
      forecast: Math.round(info.pred),
      lo80: Math.round(Math.max(0, info.pred - 1.2816 * seW)),
      hi80: Math.round(info.pred + 1.2816 * seW),
      lo95: Math.round(Math.max(0, info.pred - 1.96 * seW)),
      hi95: Math.round(info.pred + 1.96 * seW),
    });
  }

  const recent14 = fullWithT.slice(-Math.min(14, fullWithT.length));
  const recent2wAvg = (recent14.reduce((s, x) => s + x.actual, 0) / recent14.length) * 7;

  return {
    city,
    train_start: fitStart,
    train_end: fitEnd,
    train_days: n,
    used_official: false,
    validation_available: validationAvailable,
    validation_note: validationNote,
    history_note: historyNote,
    recent_2w_avg: Math.round(recent2wAvg),
    slope_per_day: Number(fitFull.beta[1].toFixed(2)),
    slope_per_week: Number((fitFull.beta[1] * 7).toFixed(1)),
    residual_std: Number(fitFull.sigma.toFixed(1)),
    validation: {
      train_window: valTrainWindow || `${fitStart} – ${fitEnd}`,
      test_window: valTestWindow || 'Unavailable',
      mae: Number(mae.toFixed(1)),
      rmse: Number(rmse.toFixed(1)),
      mape: Number(mape.toFixed(2)),
      naive_mae: Number(naiveMae.toFixed(1)),
      naive_mape: Number(naiveMape.toFixed(2)),
      holdout_rows: holdoutRows,
    },
    dow_effects: DOW_NAMES.map((dow, i) => ({
      dow,
      effect: Number((i === 0 ? 0 : fitFull.beta[i + 1]).toFixed(1)),
    })),
    daily,
    weekly,
  };
}

import { useState, type ChangeEvent } from 'react';
import { Upload, CheckCircle2 } from 'lucide-react';
import type { ZipptoAnalytics } from '../../types/analytics';
import { formatNum } from '../../utils/dataEngine';
import { KpiCard } from '../KpiCard';

interface DataQualityPageProps {
  data: ZipptoAnalytics;
}

type IssueTab = 'duplicates' | 'utc_shifts' | 'city_variants' | 'test_orders' | 'refund_links';

interface UploadAudit {
  fileName: string;
  rows: number;
  utcRows: number;
  uniqueOrderIds: number;
  dupOrderIds: number;
  testRows: number;
  uniqueCities: number;
  refundRows: number;
  columns: string[];
}

export function DataQualityPage({ data }: DataQualityPageProps) {
  const [issueTab, setIssueTab] = useState<IssueTab>('duplicates');
  const [uploadAudit, setUploadAudit] = useState<UploadAudit | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const m = data.meta;
  const dq = data.data_quality;

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadBusy(true);
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        throw new Error('CSV appears empty or lacks a header row.');
      }
      const cols = lines[0].split(',').map((c) => c.trim());
      const oidIdx = cols.indexOf('order_id');
      const cityIdx = cols.indexOf('city');
      const tsIdx = cols.indexOf('created_at');
      const srcIdx = cols.indexOf('source_system');
      const statusIdx = cols.indexOf('status');
      const testIdx = cols.indexOf('is_test');

      const seenOids = new Set<string>();
      const cities = new Set<string>();
      let utcRows = 0;
      let dupOrderIds = 0;
      let testRows = 0;
      let refundRows = 0;

      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',');
        if (oidIdx >= 0) {
          const oid = parts[oidIdx];
          if (seenOids.has(oid)) dupOrderIds++;
          else seenOids.add(oid);
        }
        if (cityIdx >= 0 && parts[cityIdx] !== undefined) cities.add(parts[cityIdx]);
        if ((tsIdx >= 0 && parts[tsIdx]?.endsWith('Z')) || (srcIdx >= 0 && parts[srcIdx] === 'legacy_pos')) utcRows++;
        if (testIdx >= 0 && parts[testIdx] === 'True') testRows++;
        if (statusIdx >= 0 && parts[statusIdx] === 'REFUNDED') refundRows++;
      }

      setUploadAudit({
        fileName: file.name,
        rows: lines.length - 1,
        utcRows,
        uniqueOrderIds: seenOids.size,
        dupOrderIds,
        testRows,
        uniqueCities: cities.size,
        refundRows,
        columns: cols,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    } finally {
      setUploadBusy(false);
    }
  };

  const tabRows = dq.sample_issues[issueTab] ?? [];
  const tabCols = tabRows.length > 0 ? Object.keys(tabRows[0]) : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Data Quality &amp; ETL Audit Trail</h2>
        <p className="text-xs text-slate-400">
          Every raw anomaly identified, documented, and fixed transparently before computing business metrics · Zero silent drops
        </p>
      </div>

      {/* Headline DQ KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard label="Raw Order Rows" value={formatNum(m.raw_rows)} subtext="orders.csv untouched snapshot" />
        <KpiCard label="UTC Timestamps" value={formatNum(m.raw_utc_rows)} subtext="30.04% · legacy_pos ISO ...Z" tone="warning" />
        <KpiCard label="Duplicates Removed" value={formatNum(m.dup_rows_removed)} subtext={`${formatNum(m.exact_raw_dups)} exact + ${formatNum(m.disguised_dups)} disguised`} tone="negative" />
        <KpiCard label="Test Orders Removed" value={formatNum(m.test_rows_removed)} subtext={`${formatNum(m.raw_test_rows)} raw (C_TEST_QA, ₹1)`} tone="warning" />
        <KpiCard label="Clean Delivered" value={formatNum(m.delivered_all_16w)} subtext="0 null GMV · 0 integrity errors" tone="positive" />
      </div>

      {/* Audit Table */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-white">Reproducible Cleaning Waterfall Table</h3>
          <p className="text-xs text-slate-400">Exact row lineage from 340,249 raw CSV records to 316,981 delivered analytical orders</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-2 text-left font-medium">Step</th>
                <th className="py-2.5 px-2 text-left font-medium">Issue Detected</th>
                <th className="py-2.5 px-2 text-right font-medium">Records Affected</th>
                <th className="py-2.5 px-2 text-left font-medium">Cleaning Action</th>
                <th className="py-2.5 px-2 text-right font-medium">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {dq.steps.map((s) => (
                <tr key={s.step} className="hover:bg-slate-800/30">
                  <td className="py-3 px-2 font-medium text-white whitespace-nowrap">{s.step}</td>
                  <td className="py-3 px-2 text-slate-300 max-w-xs leading-relaxed">{s.issue}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-amber-300 whitespace-nowrap">
                    {formatNum(s.records_affected)}
                  </td>
                  <td className="py-3 px-2 text-slate-400 max-w-sm leading-relaxed">{s.action}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-emerald-300 font-semibold whitespace-nowrap">
                    {formatNum(s.records_remaining)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* City Spelling Variants + Critical Traps */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-white">City Spelling Normalization (13 Variants → 4 Canonical)</h3>
            <p className="text-xs text-slate-400">{formatNum(m.raw_city_fixed)} raw rows corrected for casing, aliases, or trailing spaces</p>
          </div>
          <div className="space-y-3">
            {dq.city_spellings.map((group) => (
              <div key={group.canonical} className="border-b border-slate-800/60 pb-3 last:border-b-0 last:pb-0">
                <div className="text-xs font-semibold text-white mb-1.5">{group.canonical}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {group.variants.map((v) => (
                    <div key={v.raw} className="flex items-center justify-between bg-[#080D1A] border border-slate-800 rounded px-2.5 py-1.5">
                      <span className="font-mono text-slate-300 truncate" title={`"${v.raw}"`}>
                        &quot;{v.raw}&quot;
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 ml-1.5">{formatNum(v.count)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-6 bg-[#0E1629] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Three Subtle Traps Verified &amp; Resolved</h3>
            <p className="text-xs text-slate-400">Why naive pandas <span className="font-mono">drop_duplicates()</span> or UTC slicing fails</p>
          </div>
          <div className="space-y-3.5 text-xs leading-relaxed">
            <div className="pb-3 border-b border-slate-800/70">
              <div className="font-semibold text-white mb-1">1. Disguised Duplicates ({formatNum(m.disguised_dups)} missed by full-row dedup)</div>
              <p className="text-slate-400">
                Exact full-row dedup catches only <span className="font-mono text-slate-200">{formatNum(m.exact_raw_dups)}</span> duplicates.
                After normalizing city spellings and UTC→IST timestamps, <span className="font-mono text-white font-medium">{formatNum(m.dup_rows_removed)}</span> duplicate order_ids exist with <span className="text-emerald-400">zero field mismatches</span>.
              </p>
            </div>
            <div className="pb-3 border-b border-slate-800/70">
              <div className="font-semibold text-white mb-1">2. UTC→IST Shift Across Midnight Window</div>
              <p className="text-slate-400">
                All <span className="font-mono text-slate-200">{formatNum(m.raw_utc_rows)}</span> <span className="font-mono">legacy_pos</span> rows are stamped in UTC.
                Converting +05:30 shifts <span className="font-mono text-white font-medium">{formatNum(m.utc_flipped_to_night)}</span> delivered orders into Night (00–04 IST) and <span className="font-mono text-white font-medium">{formatNum(m.utc_flipped_to_day)}</span> out of Night—and eliminates all false pre-launch night orders (0 remain).
              </p>
            </div>
            <div>
              <div className="font-semibold text-white mb-1">3. Refund Rows Carry Their Own Timestamp</div>
              <p className="text-slate-400">
                All <span className="font-mono text-slate-200">{formatNum(m.refund_rows)}</span> <span className="font-mono">REFUNDED</span> rows (suffix <span className="font-mono">-R</span>, negative GMV) map 1-to-1 to a delivered order, but {formatNum(m.refunds_diff_band)} of {formatNum(m.refund_rows)} have a refund timestamp in a <em>different</em> night/day band than the parent order. Joining on <span className="font-mono">base_order_id</span> attributes refunds correctly.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sample Raw Issue Records Inspector */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Real Anomaly Sample Inspector</h3>
            <p className="text-xs text-slate-400">Verbatim sample rows from orders.csv demonstrating each cleaning rule</p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#080D1A] border border-slate-800 rounded-lg">
            {([
              ['duplicates', 'Duplicates'],
              ['utc_shifts', 'UTC→IST Shifts'],
              ['city_variants', 'City Variants'],
              ['test_orders', 'Test Orders'],
              ['refund_links', 'Refund Links'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setIssueTab(key)}
                className={`px-2.5 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                  issueTab === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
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
                {tabCols.map((col) => (
                  <th key={col} className="py-2 px-2 text-left font-medium font-mono whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {tabRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-800/30">
                  {tabCols.map((col) => (
                    <td key={col} className="py-2 px-2 font-mono text-slate-300 whitespace-nowrap">
                      {String(row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reviewer CSV Upload Quick-Audit */}
      <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Verify Your Own orders.csv (In-Browser Audit)</h3>
            <p className="text-xs text-slate-400">
              Upload any orders CSV locally to cross-check raw row count, UTC timestamps, duplicate order_ids, test flags, and refund rows. Never leaves your browser.
            </p>
          </div>
          <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-blue-400" />
            <span>{uploadBusy ? 'Scanning CSV…' : 'Upload CSV to Verify'}</span>
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {uploadError && (
          <div className="mt-3 text-xs text-rose-400">{uploadError}</div>
        )}

        {uploadAudit && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>Scanned {uploadAudit.fileName} — {formatNum(uploadAudit.rows)} data rows</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              {[
                ['Rows', formatNum(uploadAudit.rows)],
                ['Unique order_id', formatNum(uploadAudit.uniqueOrderIds)],
                ['Duplicate IDs', formatNum(uploadAudit.dupOrderIds)],
                ['UTC Rows', formatNum(uploadAudit.utcRows)],
                ['Test Rows', formatNum(uploadAudit.testRows)],
                ['Refund Rows', formatNum(uploadAudit.refundRows)],
              ].map(([k, v]) => (
                <div key={k} className="bg-[#080D1A] border border-slate-800 rounded-lg px-3 py-2">
                  <div className="text-[11px] text-slate-500">{k}</div>
                  <div className="font-mono tabular-nums font-semibold text-white mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

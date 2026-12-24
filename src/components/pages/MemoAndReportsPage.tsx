import { Download, Printer, CheckCircle2 } from 'lucide-react';
import type { ZipptoAnalytics } from '../../types/analytics';
import {
  build12AnswersMarkdown,
  buildAllQueriesSQL,
  buildCfoMemoMarkdown,
  buildExecutiveReportMarkdown,
} from '../../data/reportExports';
import { triggerDownload } from '../../utils/dataEngine';

interface MemoAndReportsPageProps {
  data: ZipptoAnalytics;
}

export function MemoAndReportsPage({ data }: MemoAndReportsPageProps) {
  return (
    <div className="space-y-6">
      {/* Action Header (hidden when printing PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-lg font-semibold text-white">One-Page CFO Decision Memo &amp; Report Exports</h2>
          <p className="text-xs text-slate-400">
            Print-ready 1-page PDF memo, AI verification log, and downloadable reproducible SQL &amp; Markdown reports
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save CFO Memo PDF
          </button>
          <button
            onClick={() => triggerDownload('executive_report.md', buildExecutiveReportMarkdown(data))}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Full Report (.md)
          </button>
          <button
            onClick={() => triggerDownload('cfo_memo.md', buildCfoMemoMarkdown(data))}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CFO Memo (.md)
          </button>
          <button
            onClick={() => triggerDownload('zippto_all_queries.sql', buildAllQueriesSQL(data))}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            SQL Suite (.sql)
          </button>
        </div>
      </div>

      {/* 1-PAGE PRINTABLE CFO MEMO */}
      <article className="print-memo bg-[#0E1629] border border-slate-800/80 rounded-xl p-6 sm:p-8 space-y-6 max-w-5xl">
        {/* Memo Header */}
        <header className="border-b border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-blue-400 print-accent mb-1">
              Executive Decision Memorandum · 21 December 2026
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              ZIPTTO NIGHT OWL — Investment Decision
            </h1>
          </div>
          <div className="text-xs text-slate-400 space-y-0.5 sm:text-right">
            <div><strong className="text-slate-200">To:</strong> CFO &amp; Head of Growth</div>
            <div><strong className="text-slate-200">Window:</strong> 28 Sep – 22 Nov 2026 IST (W9–W16)</div>
            <div><strong className="text-slate-200">Data:</strong> 316,981 delivered (173,726 post-launch)</div>
          </div>
        </header>

        {/* Decision */}
        <section className="print-surface bg-[#080D1A] border border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-xs font-semibold text-amber-400 mb-1">
            Recommendation: MODIFY (Do Not Shut Down — Do Not Subsidize)
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">
            Keep Night Owl live, <strong>end the blanket ₹25 free-delivery waiver immediately</strong>, and{' '}
            <strong>consolidate Gurugram and Hyderabad from 4 night-enabled stores to 2 hub stores per city</strong>.
            Nights are losing cash today (<span className="font-mono print-neg text-rose-400 font-semibold">−₹6.32L</span> total,{' '}
            <span className="font-mono print-neg text-rose-400 font-semibold">−₹21.52/order</span>), validating the CFO&apos;s concern—yet
            Bengaluru (<span className="font-mono print-pos text-emerald-400">+₹10.58/order</span>) and Mumbai (
            <span className="font-mono print-pos text-emerald-400">+₹4.31/order</span>) already earn positive contribution margin
            at full delivery fee, with an <span className="font-mono">85.72%</span> night repeat rate.
          </p>
        </section>

        {/* 3 Strongest Pieces of Evidence */}
        <section>
          <h2 className="text-sm font-semibold text-white mb-3">Three Strongest Pieces of Evidence</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
            <div className="print-surface bg-[#080D1A] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-mono text-base font-semibold text-rose-400 print-neg">83.8% of losses</div>
              <div className="font-semibold text-white">Low store-night density in 2 cities</div>
              <p className="text-slate-400">
                Variable margin before fixed store cost is <strong>+₹48.71/order</strong>. Fixed cost (₹2,300/store-night)
                splits across 45.0 orders/night in Bengaluru (−₹1.77/order) vs 22.6 in Hyderabad (−₹52.14/order).
                Gurugram &amp; Hyderabad drive 35% of volume but −₹5.29L of the −₹6.32L loss.
              </p>
            </div>
            <div className="print-surface bg-[#080D1A] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-mono text-base font-semibold text-amber-400">+36.6% → −0.03%</div>
              <div className="font-semibold text-white">Free-delivery lift collapsed to zero</div>
              <p className="text-slate-400">
                Pooled 8-week ITT lift looks strong (+14.85%, p &lt; 0.0001), but decayed every week to −0.03% in W16
                [−7.5%, +7.4%]. Meanwhile it cut total contribution margin by <strong>−₹14.16 per assigned user</strong> (−4.34%, p &lt; 0.0001).
              </p>
            </div>
            <div className="print-surface bg-[#080D1A] border border-slate-800 rounded-lg p-4 space-y-1.5">
              <div className="font-mono text-base font-semibold text-blue-400 print-accent">85.72% repeat</div>
              <div className="font-semibold text-white">Strong night habit, no day spillover</div>
              <p className="text-slate-400">
                7,687 of 8,968 night buyers placed 2+ night orders in 8 weeks. However, free delivery did not lift
                day orders (+0.95%, p = 0.275), and night users placed slightly fewer day orders than day-only buyers (3.44 vs 3.97).
              </p>
            </div>
          </div>
        </section>

        {/* Night vs Day + City Impact Table */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <h2 className="text-sm font-semibold text-white mb-2">Night vs Day Unit Economics (Per Order)</h2>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 text-left font-medium">Metric</th>
                  <th className="py-1.5 text-right font-medium">Night</th>
                  <th className="py-1.5 text-right font-medium">Day</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                <tr><td className="py-1.5 font-sans text-slate-300">Delivered Orders</td><td className="text-right">29,343 (16.9%)</td><td className="text-right">144,383 (83.1%)</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-300">AOV (GMV)</td><td className="text-right">₹475.08</td><td className="text-right">₹575.30</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-300">Net Revenue</td><td className="text-right">₹113.71</td><td className="text-right">₹138.99</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-300">Rider + Packaging</td><td className="text-right">₹65.00</td><td className="text-right">₹41.81</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-300">Night Store Fixed</td><td className="text-right">₹70.23</td><td className="text-right">₹0.00</td></tr>
                <tr className="font-semibold"><td className="py-1.5 font-sans text-white">Contribution Margin</td><td className="text-right text-rose-400 print-neg">−₹21.52</td><td className="text-right text-emerald-400 print-pos">+₹97.17</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-400">Refund-Adjusted CM</td><td className="text-right text-slate-300">−₹24.36</td><td className="text-right text-slate-300">+₹94.88</td></tr>
                <tr><td className="py-1.5 font-sans text-slate-400">On-Time / Refund Rate</td><td className="text-right text-slate-300">80.3% / 2.72%</td><td className="text-right text-slate-300">66.6% / 1.81%</td></tr>
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white mb-2">City Profitability &amp; Full-Fee Scenario</h2>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 text-left font-medium">City</th>
                  <th className="py-1.5 text-right font-medium">Current</th>
                  <th className="py-1.5 text-right font-medium">Control (₹25)</th>
                  <th className="py-1.5 text-right font-medium">Full-Fee 8w</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                <tr><td className="py-1.5 font-sans text-white font-medium">Bengaluru</td><td className="text-right text-rose-400 print-neg">−₹1.77</td><td className="text-right text-emerald-400 print-pos">+₹10.58</td><td className="text-right text-emerald-400 print-pos">+₹1.16L</td></tr>
                <tr><td className="py-1.5 font-sans text-white font-medium">Mumbai</td><td className="text-right text-rose-400 print-neg">−₹9.41</td><td className="text-right text-emerald-400 print-pos">+₹4.31</td><td className="text-right text-emerald-400 print-pos">+₹0.38L</td></tr>
                <tr><td className="py-1.5 font-sans text-white font-medium">Gurugram</td><td className="text-right text-rose-400 print-neg">−₹50.65</td><td className="text-right text-rose-400 print-neg">−₹37.14</td><td className="text-right text-rose-400 print-neg">−₹1.94L</td></tr>
                <tr><td className="py-1.5 font-sans text-white font-medium">Hyderabad</td><td className="text-right text-rose-400 print-neg">−₹52.14</td><td className="text-right text-rose-400 print-neg">−₹38.24</td><td className="text-right text-rose-400 print-neg">−₹1.98L</td></tr>
              </tbody>
            </table>
            <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
              Consolidating Gurugram and Hyderabad to 2 hub stores each cuts fixed night store cost by ₹5.15L per 8 weeks, pushing density from ~23 to ~46 orders/store-night—above the ~37 orders/store-night full-fee breakeven.
            </p>
          </div>
        </section>

        {/* Risks + Next Steps */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-800 text-xs leading-relaxed">
          <div>
            <h2 className="text-sm font-semibold text-white mb-2">Key Risks &amp; Unmeasured Value</h2>
            <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
              <li><strong>Long-term LTV unmeasured:</strong> 56 days cannot prove 6–12 month retention or competitive share defense.</li>
              <li><strong>Hub consolidation SLA risk:</strong> 2 hubs/city lengthens delivery radius; monitor 80.3% on-time SLA closely.</li>
              <li><strong>Fee restoration elasticity:</strong> Full-fee scenario holds volume constant; W16 decay to −0.03% lowers risk, but monitor W17–W18 dip.</li>
              <li><strong>Higher night refunds:</strong> 2.72% vs 1.81% day reduces true night CM by an extra ₹2.84/order beyond the cost-sheet formula.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white mb-2">4-Week Action Plan</h2>
            <ol className="space-y-1.5 text-slate-300 list-decimal list-inside">
              <li><strong>Week 1:</strong> Restore standard ₹25 night delivery fee for the treatment cohort; track order retention vs W16.</li>
              <li><strong>Week 2:</strong> Pilot 2-hub night operations in Gurugram and Hyderabad (saving ₹64.4K/week in store overhead).</li>
              <li><strong>Week 3:</strong> Test ₹400 minimum basket or late-night bundles to close the ₹100 AOV gap vs daytime.</li>
              <li><strong>Week 4:</strong> Root-cause audit of night refunds (2.72%) and review hub profitability vs 37 orders/store-night breakeven.</li>
            </ol>
          </div>
        </section>
      </article>

      {/* AI Judgment & Verification Section (hidden in 1-page CFO print PDF) */}
      <section className="no-print bg-[#0E1629] border border-slate-800/80 rounded-xl p-6 space-y-5 max-w-5xl">
        <div>
          <h2 className="text-base font-semibold text-white">How AI Assisted — and How Results Were Verified</h2>
          <p className="text-xs text-slate-400">Honest engineering log covering acceleration, independent SQL verification, and real analytical mistakes caught before publishing</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs leading-relaxed">
          <div className="space-y-3">
            <div>
              <div className="font-semibold text-white mb-1">Where AI accelerated the work</div>
              <p className="text-slate-400">
                Rapid schema profiling across 7 CSV/JSON files, writing the reproducible SQLite verification suite, implementing OLS trend + day-of-week linear algebra for forecasting, and building the interactive multi-dimensional analytics interface.
              </p>
            </div>
            <div>
              <div className="font-semibold text-white mb-1">How every number was independently verified</div>
              <p className="text-slate-400">
                Every headline metric was cross-checked via two separate code paths: pure Python ETL loops and explicit SQL queries inside SQLite (`delivered_orders` + `experiment_assignment`), asserting 0 discrepancy across all 316,981 delivered orders and exact store-night cost reconciliation (₹2,060,800 theoretical = ₹2,060,800 allocated).
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="font-semibold text-rose-400 mb-1">Real pitfalls caught during verification</div>
              <p className="text-slate-300">
                <strong>1. Disguised duplicates:</strong> Naive exact-row deduplication only removes <span className="font-mono">1,133</span> rows, missing <span className="font-mono">2,569</span> duplicates masked by city spellings or UTC vs IST formatting. Normalizing <em>before</em> deduplicating by <span className="font-mono">order_id</span> caught all <span className="font-mono">3,702</span>.<br />
                <strong>2. Refund timestamps:</strong> Initially assuming refunds share the parent order&apos;s timestamp misclassifies <span className="font-mono">4,303</span> of <span className="font-mono">10,005</span> refunds into the wrong night/day band. Joining on <span className="font-mono">base_order_id</span> fixed Q2 and Q9.<br />
                <strong>3. Trend forecast trap:</strong> A linear trend looked tidy visually, but chronological holdout validation revealed naive seasonal lag-7 beat it (MAPE 3.47% vs 4.61%) because the decline was early novelty decay, not perpetual shrinkage.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800">
          <div className="text-xs font-semibold text-white mb-2.5">Reproducibility Checklist</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-300">
            {[
              'Raw snapshot untouched (340,249 rows)',
              'UTC → IST (+05:30) verified (0 pre-launch night)',
              '13 city variants → 4 canonical names',
              'Refunds separated & linked 1-to-1 (10,005)',
              'All 12 answers verified via SQLite SQL',
              'User-level ITT & cluster-robust SEs',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-3">
          <button
            onClick={() => triggerDownload('12_business_answers.md', build12AnswersMarkdown(data))}
            className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-4"
          >
            Download 12_business_answers.md
          </button>
          <span className="text-slate-600">·</span>
          <button
            onClick={() => triggerDownload('cfo_memo.md', buildCfoMemoMarkdown(data))}
            className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-4"
          >
            Download cfo_memo.md
          </button>
          <span className="text-slate-600">·</span>
          <button
            onClick={() => triggerDownload('zippto_all_queries.sql', buildAllQueriesSQL(data))}
            className="text-xs text-blue-400 hover:text-blue-300 underline underline-offset-4"
          >
            Download SQL suite
          </button>
        </div>
      </section>
    </div>
  );
}

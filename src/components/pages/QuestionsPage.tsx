import { useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import type { ZipptoAnalytics } from '../../types/analytics';
import { build12AnswersMarkdown, buildAllQueriesSQL } from '../../data/reportExports';
import { triggerDownload } from '../../utils/dataEngine';
import { EmptyState } from '../EmptyState';

interface QuestionsPageProps {
  data: ZipptoAnalytics;
}

export function QuestionsPage({ data }: QuestionsPageProps) {
  const [search, setSearch] = useState('');
  const [expandedSql, setExpandedSql] = useState<number | null>(1);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const filtered = data.questions_12.filter((q) => {
    if (!search.trim()) return true;
    const t = search.toLowerCase();
    return (
      q.question.toLowerCase().includes(t) ||
      q.answer.toLowerCase().includes(t) ||
      q.denominator.toLowerCase().includes(t) ||
      q.interpretation.toLowerCase().includes(t)
    );
  });

  const handleCopy = (num: number, sql: string) => {
    navigator.clipboard?.writeText(sql);
    setCopiedId(num);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Business Questions — All 12 Verified Answers &amp; SQL</h2>
          <p className="text-xs text-slate-400">
            Official full-dataset baseline · Cleaned delivered orders · Night = 00:00–04:00 IST · Since launch = 28 Sep 2026 00:00 IST · All 12 queries verified in SQLite
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => triggerDownload('06_all_12_answers.sql', buildAllQueriesSQL(data))}
            className="h-9 px-3.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download SQL
          </button>
          <button
            onClick={() => triggerDownload('12_business_answers.md', build12AnswersMarkdown(data))}
            className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Markdown
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search questions, answers, denominators, or insights..."
          className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#0E1629] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
      </div>

      {/* Answer Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No business questions match your search"
          description={`Nothing matched "${search}". Try searching for GMV, refund, duplicate, UTC, or experiment.`}
          actionLabel="Clear Search"
          onAction={() => setSearch('')}
        />
      ) : (
        <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-800/70">
            {filtered.map((q) => {
              const isOpen = expandedSql === q.num;
              return (
                <div key={q.num} className="p-4 sm:p-5 hover:bg-slate-800/20 transition-colors">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-5 flex gap-3">
                      <span className="font-mono text-xs font-semibold text-blue-400 pt-0.5 w-6 shrink-0">
                        Q{q.num}
                      </span>
                      <div className="space-y-1.5">
                        <div className="text-sm font-medium text-white leading-snug">{q.question}</div>
                        <p className="text-xs text-slate-400 leading-relaxed">{q.interpretation}</p>
                        <div className="text-[11px] text-slate-500 pt-0.5">
                          <span className="text-slate-400 font-medium">Denominator:</span> {q.denominator}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="text-slate-400 font-medium">Filters:</span> {q.filters_used}
                        </div>
                      </div>
                    </div>
                    <div className="lg:col-span-5">
                      <div className="text-xs text-slate-500 mb-1">Verified Answer</div>
                      <div className="font-mono tabular-nums text-sm font-semibold text-emerald-300 leading-snug">
                        {q.answer}
                      </div>
                      {q.ranked_cities && (
                        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                          {q.ranked_cities.map((c) => (
                            <div key={c.city} className="flex justify-between">
                              <span className="font-sans text-slate-400">
                                {c.rank}. {c.city}
                              </span>
                              <span className="text-slate-200">₹{c.net_gmv.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="lg:col-span-2 flex lg:justify-end">
                      <button
                        onClick={() => setExpandedSql(isOpen ? null : q.num)}
                        className="px-3 py-1.5 rounded-lg border border-slate-700/80 hover:bg-slate-800 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                      >
                        {isOpen ? 'Hide SQL' : 'View SQL'}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-4 lg:ml-9 bg-[#080D1A] border border-slate-800 rounded-lg overflow-hidden">
                      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800 text-[11px] text-slate-400">
                        <span>Executable SQLite SQL (run after sql/01_cleaning_pipeline.sql)</span>
                        <button
                          onClick={() => handleCopy(q.num, q.sql)}
                          className="flex items-center gap-1 text-blue-400 hover:text-blue-300 transition-colors"
                        >
                          {copiedId === q.num ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
                        {q.sql}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

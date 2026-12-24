/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { Menu, Download, MessageSquare } from 'lucide-react';
import analyticsRaw from './data/zipptoAnalytics.json';
import type { FilterState, PageId, ZipptoAnalytics } from './types/analytics';
import { filterCube, triggerDownload } from './utils/dataEngine';
import { buildExecutiveReportMarkdown } from './data/reportExports';
import { Sidebar } from './components/Sidebar';
import { FilterBar } from './components/FilterBar';
import { OverviewPage } from './components/pages/OverviewPage';
import { UnitEconomicsPage } from './components/pages/UnitEconomicsPage';
import { QuestionsPage } from './components/pages/QuestionsPage';
import { ExperimentPage } from './components/pages/ExperimentPage';
import { CustomersPage } from './components/pages/CustomersPage';
import { DataQualityPage } from './components/pages/DataQualityPage';
import { ForecastPage } from './components/pages/ForecastPage';
import { MemoAndReportsPage } from './components/pages/MemoAndReportsPage';
import { AskDataPage } from './components/pages/AskDataPage';

const data = analyticsRaw as unknown as ZipptoAnalytics;

const DEFAULT_FILTERS: FilterState = {
  city: 'all',
  period: 'post_launch',
  band: 'all',
  expGroup: 'all',
};

const PAGE_TITLES: Record<PageId, string> = {
  overview: 'Executive Overview',
  economics: 'Unit Economics',
  questions: '12 Business Questions & SQL',
  experiment: 'Experiment Results',
  customers: 'Customer Behaviour',
  quality: 'Data Quality Audit',
  forecast: 'Demand Forecast',
  memo: 'CFO Memo & Reports',
  ask: 'Ask the Data (Rule-Based)',
};

const FILTERABLE_PAGES = new Set<PageId>([
  'overview',
  'economics',
  'experiment',
  'customers',
  'forecast',
  'ask',
]);

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);

  const filteredRows = useMemo(() => filterCube(data.cube, filters), [filters]);
  const filteredOrderCount = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.o, 0),
    [filteredRows]
  );

  // Page-specific order counts ignoring hidden/non-applicable controls
  const scopedFilterMeta = useMemo(() => {
    if (activePage === 'experiment') {
      const orders = data.cube
        .filter((r) => {
          if (filters.city !== 'all' && r.c !== filters.city) return false;
          if (/^W(9|1[0-6])$/.test(filters.period)) {
            if (r.w !== parseInt(filters.period.slice(1), 10)) return false;
          } else if (filters.period === 'pre_launch') {
            if (r.w >= 9) return false;
          } else if (r.w < 9) {
            return false;
          }
          if (filters.expGroup !== 'all' && r.eg !== filters.expGroup) return false;
          return true;
        })
        .reduce((s, r) => s + r.o, 0);
      return {
        count: orders,
        countLabel: 'orders in experiment slice',
        showBand: false,
        showExpGroup: true,
        showPreLaunch: true,
        periodLabel: 'All Experiment Weeks (W9–W16)',
        note: 'Hour-band filter is omitted because randomization occurred at customer level; post-launch experiment window is W9–W16.',
      };
    }
    if (activePage === 'customers') {
      const rows = filterCube(data.cube, { ...filters, band: 'all', expGroup: 'all' });
      return {
        count: rows.reduce((s, r) => s + r.o, 0),
        countLabel: 'delivered orders in scope',
        showBand: false,
        showExpGroup: false,
        showPreLaunch: true,
        periodLabel: 'Since Launch (W9–W16)',
        note: 'City & period filter the activity KPIs and chart; longitudinal repeat/cohort tables remain on the official 42,000-customer baseline.',
      };
    }
    if (activePage === 'forecast') {
      const nightOrders = data.daily_cube
        .filter((r) => {
          if (filters.city !== 'all' && r.c !== filters.city) return false;
          if (/^W(9|1[0-6])$/.test(filters.period)) {
            return r.w === parseInt(filters.period.slice(1), 10);
          }
          return r.w >= 9;
        })
        .reduce((s, r) => s + r.night, 0);
      return {
        count: nightOrders,
        countLabel: 'historical night orders',
        showBand: false,
        showExpGroup: false,
        showPreLaunch: false,
        periodLabel: 'Full Post-Launch History (W9–W16)',
        note: 'Forecast dynamically refits OLS trend + day-of-week seasonality on the selected city and date range (00:00–03:59 IST only).',
      };
    }
    return {
      count: filteredOrderCount,
      countLabel: 'delivered orders',
      showBand: true,
      showExpGroup: true,
      showPreLaunch: true,
      periodLabel: 'Since Launch (W9–W16)',
      note:
        activePage === 'ask'
          ? 'Filters apply to ad-hoc slice queries; curated answers state their own scope.'
          : 'Global filters carry across Overview, Unit Economics, Experiment, Customers, Forecast & Ask Data (non-applicable controls hidden per page).',
    };
  }, [activePage, filters, filteredOrderCount]);

  const showFilterBar = FILTERABLE_PAGES.has(activePage);

  return (
    <div className="min-h-screen flex bg-[#080D1A] text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelect={setActivePage}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean single-row top header */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 bg-[#080D1A]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">Analytics</span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-semibold text-white truncate">{PAGE_TITLES[activePage]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activePage !== 'ask' && (
              <button
                onClick={() => setActivePage('ask')}
                className="h-9 px-3.5 rounded-lg border border-slate-700/80 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-violet-400" />
                <span className="hidden sm:inline">Ask Data (Rules)</span>
              </button>
            )}
            <button
              onClick={() => triggerDownload('zippto_executive_report.md', buildExecutiveReportMarkdown(data))}
              className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Report</span>
            </button>
          </div>
        </header>

        {/* Main workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {showFilterBar && (
            <FilterBar
              filters={filters}
              onChange={setFilters}
              onReset={() => setFilters(DEFAULT_FILTERS)}
              filteredOrders={scopedFilterMeta.count}
              countLabel={scopedFilterMeta.countLabel}
              showBand={scopedFilterMeta.showBand}
              showExpGroup={scopedFilterMeta.showExpGroup}
              showPreLaunch={scopedFilterMeta.showPreLaunch}
              periodLabel={scopedFilterMeta.periodLabel}
              note={scopedFilterMeta.note}
            />
          )}

          {!showFilterBar && (
            <div className="text-xs text-slate-400 bg-[#0E1629]/60 border border-slate-800/70 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 no-print">
              <span>
                Official full-dataset view · All 4 cities · {data.meta.raw_rows.toLocaleString('en-IN')} raw → {data.meta.delivered_all_16w.toLocaleString('en-IN')} delivered ({data.meta.delivered_since_launch.toLocaleString('en-IN')} since launch)
              </span>
              <span className="text-slate-500">
                Filters do not apply on governance/report pages · Active on Overview, Unit Economics, Experiment, Customers, Forecast &amp; Ask Data
              </span>
            </div>
          )}

          {activePage === 'overview' && (
            <OverviewPage
              data={data}
              filters={filters}
              filteredRows={filteredRows}
              onNavigate={setActivePage}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            />
          )}
          {activePage === 'economics' && (
            <UnitEconomicsPage
              data={data}
              filters={filters}
              filteredRows={filteredRows}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
            />
          )}
          {activePage === 'questions' && <QuestionsPage data={data} />}
          {activePage === 'experiment' && <ExperimentPage data={data} filters={filters} />}
          {activePage === 'customers' && <CustomersPage data={data} filters={filters} />}
          {activePage === 'quality' && <DataQualityPage data={data} />}
          {activePage === 'forecast' && <ForecastPage data={data} filters={filters} />}
          {activePage === 'memo' && <MemoAndReportsPage data={data} />}
          {activePage === 'ask' && (
            <AskDataPage data={data} filters={filters} filteredRows={filteredRows} />
          )}
        </main>

        {/* Quiet footer */}
        <footer className="px-4 sm:px-6 lg:px-8 py-4 border-t border-slate-800/60 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>Zippto Night Owl Analytics · Data updated from zippto_night_owl_v1.1 (3 Aug – 22 Nov 2026 IST)</span>
          <span>All figures computed directly from cleaned records and cross-verified in SQLite</span>
        </footer>
      </div>
    </div>
  );
}

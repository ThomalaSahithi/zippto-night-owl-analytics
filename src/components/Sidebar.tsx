import {
  LayoutDashboard,
  IndianRupee,
  ListChecks,
  FlaskConical,
  Users,
  ShieldCheck,
  TrendingUp,
  FileText,
  MessageSquare,
  Moon,
  X,
} from 'lucide-react';
import type { PageId } from '../types/analytics';

interface SidebarProps {
  activePage: PageId;
  onSelect: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; group: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Executive Overview', group: 'Analytics', icon: LayoutDashboard },
  { id: 'economics', label: 'Unit Economics', group: 'Analytics', icon: IndianRupee },
  { id: 'experiment', label: 'Experiment Results', group: 'Analytics', icon: FlaskConical },
  { id: 'customers', label: 'Customer Behaviour', group: 'Analytics', icon: Users },
  { id: 'forecast', label: 'Demand Forecast', group: 'Analytics', icon: TrendingUp },
  { id: 'questions', label: '12 Questions & SQL', group: 'Governance', icon: ListChecks },
  { id: 'quality', label: 'Data Quality Audit', group: 'Governance', icon: ShieldCheck },
  { id: 'memo', label: 'CFO Memo & Reports', group: 'Decision', icon: FileText },
  { id: 'ask', label: 'Ask the Data (Rules)', group: 'Decision', icon: MessageSquare },
];

export function Sidebar({ activePage, onSelect, mobileOpen, onCloseMobile }: SidebarProps) {
  const groups = ['Analytics', 'Governance', 'Decision'];

  const navContent = (
    <div className="flex flex-col h-full bg-[#0B1224] border-r border-slate-800/80">
      {/* Brand mark */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Moon className="w-4 h-4 text-blue-400" />
          </div>
          <span className="font-semibold text-[15px] tracking-tight text-white whitespace-nowrap truncate">
            Zippto Night Owl
          </span>
        </div>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {groups.map((group) => (
          <div key={group}>
            <div className="px-3 mb-2 text-[11px] font-medium tracking-wider text-slate-500">
              {group}
            </div>
            <div className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active
                        ? 'bg-blue-500/15 text-blue-300 border border-blue-500/25'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet dataset reference footer */}
      <div className="px-5 py-4 border-t border-slate-800/80 text-[11px] text-slate-500 leading-relaxed shrink-0">
        <div className="text-slate-300 font-medium">Dataset v1.1 · IST (UTC+05:30)</div>
        <div>340,249 raw · 316,981 delivered</div>
        <div>3 Aug – 22 Nov 2026</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0 no-print">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

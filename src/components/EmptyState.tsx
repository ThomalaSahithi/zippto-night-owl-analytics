import { FilterX } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-10 flex flex-col items-center justify-center text-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-slate-800/80 flex items-center justify-center">
        <FilterX className="w-5 h-5 text-slate-400" />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

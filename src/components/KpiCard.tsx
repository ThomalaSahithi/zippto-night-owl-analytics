interface KpiCardProps {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'positive' | 'negative' | 'accent' | 'warning';
}

export function KpiCard({ label, value, subtext, tone = 'default' }: KpiCardProps) {
  const valueClass =
    tone === 'positive'
      ? 'text-emerald-400'
      : tone === 'negative'
      ? 'text-rose-400'
      : tone === 'accent'
      ? 'text-blue-400'
      : tone === 'warning'
      ? 'text-amber-400'
      : 'text-white';

  return (
    <div className="bg-[#0E1629] border border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
      <div className="text-[12px] font-medium text-slate-400 leading-snug">{label}</div>
      <div className={`text-xl sm:text-2xl font-semibold font-mono tabular-nums tracking-tight ${valueClass} truncate`}>
        {value}
      </div>
      {subtext && (
        <div className="text-[11px] text-slate-500 leading-snug truncate">{subtext}</div>
      )}
    </div>
  );
}

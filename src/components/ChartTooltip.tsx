interface ChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  formatter?: (value: number, name: string, dataKey?: string) => string;
}

export function ChartTooltip({ active, label, payload, formatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-[#0B1224] border border-slate-700/90 rounded-lg px-3.5 py-2.5 shadow-xl text-xs min-w-[160px]">
      {label !== undefined && (
        <div className="font-semibold text-slate-100 mb-1.5 pb-1 border-b border-slate-800">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          const name = String(entry.name ?? entry.dataKey ?? '');
          const text = formatter ? formatter(val, name, entry.dataKey) : val.toLocaleString('en-IN');
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-400">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || '#3B82F6' }}
                />
                {name}
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-100">{text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

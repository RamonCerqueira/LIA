type Serie = { label: string; a: number; b?: number };

const compact = (n: number) => {
  const abs = Math.abs(n);
  const s = abs >= 1e6 ? `${(abs / 1e6).toFixed(1)} mi` : abs >= 1e3 ? `${Math.round(abs / 1e3)} mil` : String(Math.round(abs));
  return (n < 0 ? "−" : "") + s.replace(".", ",");
};

export function BarChart({
  data, aLabel, bLabel, height = 240, aColor = "#0f172a", bColor = "#cbd5e1",
}: { data: Serie[]; aLabel: string; bLabel?: string; height?: number; aColor?: string; bColor?: string }) {
  const W = 760, padL = 52, padR = 8, padT = 12, padB = 26;
  const vals = data.flatMap((d) => [d.a, d.b ?? 0]);
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  const span = max - min || 1;
  const y = (v: number) => padT + ((max - v) / span) * (height - padT - padB);
  const y0 = y(0);
  const slot = (W - padL - padR) / data.length;
  const two = data.some((d) => d.b !== undefined);
  const bw = Math.min(two ? 16 : 26, slot / (two ? 2.6 : 1.8));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => max - t * span);

  return (
    <div>
      <div className="mb-1.5 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="size-[9px] rounded-sm" style={{ background: aColor }} />{aLabel}</span>
        {two && <span className="flex items-center gap-1.5"><i className="size-[9px] rounded-sm" style={{ background: bColor }} />{bLabel}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} width="100%" role="img" aria-label={aLabel}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#eef0f4" />
            <text x={padL - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10.5" fill="#8a94a6">{compact(t)}</text>
          </g>
        ))}
        <line x1={padL} x2={W - padR} y1={y0} y2={y0} stroke="#cfd5df" />
        {data.map((d, i) => {
          const cx = padL + slot * i + slot / 2;
          const bar = (v: number, x: number, color: string) => (
            <rect x={x} y={v >= 0 ? y(v) : y0} width={bw} height={Math.max(Math.abs(y(v) - y0), v === 0 ? 0 : 1)} rx="2.5" fill={color} />
          );
          return (
            <g key={`${d.label}-${i}`}>
              {two ? (
                <>{bar(d.a, cx - bw - 1.5, aColor)}{bar(d.b ?? 0, cx + 1.5, bColor)}</>
              ) : (
                bar(d.a, cx - bw / 2, aColor)
              )}
              <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill="#6b7686">{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Jauge semi-circulaire de couverture du point mort par le récurrent.
// Serveur-compatible (SVG pur, pas d'interactivité).
export function StarGauge({ pct }: { pct: number | null }) {
  const p = pct ?? 0;
  const capped = Math.max(0, Math.min(p / 150, 1)); // affichage borné à 150 %
  const r = 80;
  const cx = 100;
  const cy = 100;
  const circ = Math.PI * r;
  const color = p >= 100 ? "#2f7d5b" : p >= 70 ? "#b5701f" : "#c0392b";
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 118" className="w-full max-w-xs">
        <path d={arc} fill="none" stroke="var(--border-strong)" strokeWidth={16} strokeLinecap="round" />
        <path
          d={arc}
          fill="none"
          stroke={color}
          strokeWidth={16}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - capped)}
        />
        {/* repère 100 % */}
        <line
          x1={cx + r * Math.cos(Math.PI * (1 - 100 / 150))}
          y1={cy - r * Math.sin(Math.PI * (1 - 100 / 150))}
          x2={cx + (r + 10) * Math.cos(Math.PI * (1 - 100 / 150))}
          y2={cy - (r + 10) * Math.sin(Math.PI * (1 - 100 / 150))}
          stroke="#9a938a"
          strokeWidth={2}
        />
        <text
          x={cx}
          y={cy - 16}
          textAnchor="middle"
          fontSize={32}
          fontWeight={800}
          fill={color}
          style={{ fontFamily: "var(--font-montserrat), system-ui, sans-serif" }}
        >
          {pct == null ? "—" : `${Math.round(p)} %`}
        </text>
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fontSize={10}
          fontWeight={600}
          letterSpacing={1}
          fill="var(--muted)"
          style={{ textTransform: "uppercase" }}
        >
          couverture
        </text>
      </svg>
    </div>
  );
}

/** The test grid: borders on the very edge, squares, circles that must look round, the name of the screen. */
export function Pattern({ label, w, h }: { label: string; w: number; h: number }) {
  const W = Math.max(16, w);
  const H = Math.max(9, h);
  // A screen without a name says how many points it has.
  const text = label.trim() || `${Math.round(w * devicePixelRatio)} × ${Math.round(h * devicePixelRatio)}`;
  const cell = H / 9;
  const lines = (n: number, size: number) => Array.from({ length: Math.floor(n / 2 / size) * 2 + 1 }, (_, i) => n / 2 + (i - Math.floor(n / 2 / size)) * size);
  const r = H * 0.44;
  const small = H * 0.12;
  const thin = Math.min(H / 60, Math.max(1, H / 540));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: "#101114", display: "block", zIndex: 3 }}>
      <g stroke="#6B6E78" strokeWidth={thin}>
        {lines(W, cell).map((x) => (
          <line key={`x${x}`} x1={x} x2={x} y1={0} y2={H} />
        ))}
        {lines(H, cell).map((y) => (
          <line key={`y${y}`} x1={0} x2={W} y1={y} y2={y} />
        ))}
      </g>
      <g stroke="#FFFFFF" strokeWidth={thin * 2} fill="none">
        <line x1={W / 2} x2={W / 2} y1={0} y2={H} />
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} />
        <circle cx={W / 2} cy={H / 2} r={Math.min(r, W * 0.44)} />
        {[
          [small, small],
          [W - small, small],
          [W - small, H - small],
          [small, H - small],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={small * 0.8} />
        ))}
        <rect x={thin * 2} y={thin * 2} width={W - thin * 4} height={H - thin * 4} stroke="#4CD6E6" strokeWidth={thin * 4} />
      </g>
      {["#FFFFFF", "#F2C230", "#3DBB6B", "#4CD6E6", "#3F6BE0", "#D64545", "#777A84", "#000000"].map((c, i, all) => (
        <rect key={c} x={W / 2 - (all.length / 2 - i) * cell * 0.7} y={H / 2 + cell * 1.5} width={cell * 0.7} height={cell * 0.7} fill={c} />
      ))}
      <rect x={W / 2 - cell * 3} y={H / 2 - cell * 0.75} width={cell * 6} height={cell * 1.5} rx={cell * 0.15} fill="#101114" stroke="#FFFFFF" strokeWidth={thin * 2} />
      <text x={W / 2} y={H / 2} fill="#FFFFFF" fontFamily='"Geist Sans", "Segoe UI", sans-serif' fontWeight={600} fontSize={cell * 0.62} textAnchor="middle" dominantBaseline="central">
        {text.length > 16 ? `${text.slice(0, 15)}…` : text}
      </text>
    </svg>
  );
}

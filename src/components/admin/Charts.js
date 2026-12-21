// Gráficos em SVG puro (sem biblioteca). Só desenham os dados recebidos.
export function BarSeries({ series, label, color = "#a8693f" }) {
  const W = 640, H = 190, padL = 32, padB = 24, padT = 10;
  const max = Math.max(1, ...series.map((d) => d.n));
  const top = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const bw = (W - padL) / series.length;
  const y = (v) => padT + (H - padT - padB) * (1 - v / top);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: "100%", height: "auto" }}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={padL} x2={W} y1={y(top * f)} y2={y(top * f)} stroke="#e8dccd" />
          <text x={padL - 6} y={y(top * f) + 4} textAnchor="end" fontSize="10" fill="#7a6558">{Math.round(top * f)}</text>
        </g>
      ))}
      {series.map((d, i) => (
        <g key={d.day}>
          <rect x={padL + i * bw + 2} y={y(d.n)} width={Math.max(1, bw - 4)} height={H - padB - y(d.n)} rx="2" fill={color}>
            <title>{`${d.day.split("-").reverse().join("/")}: ${d.n}`}</title>
          </rect>
          {(i === 0 || i === series.length - 1 || i % 7 === 0) && (
            <text x={padL + i * bw + bw / 2} y={H - 7} textAnchor="middle" fontSize="10" fill="#7a6558">{d.day.slice(8)}/{d.day.slice(5, 7)}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function Bars({ items }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  return (
    <div className="bars">
      {items.map((i) => (
        <div className="bar" key={i.label}>
          <span>{i.label}</span>
          <span className="tr"><i style={{ width: `${(i.n / max) * 100}%` }} /></span>
          <span className="n">{i.n}</span>
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, children }) {
  return <div className="emp"><b>{title}</b>{children}</div>;
}

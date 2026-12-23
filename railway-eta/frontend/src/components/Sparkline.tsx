import { usePalette } from "./ui";

export function Sparkline({ values, width = 84, height = 24 }: { values: number[]; width?: number; height?: number }) {
  const p = usePalette();
  if (values.length < 2) return <span className="text-xs text-muted" aria-label="Not enough data for a trend">n/a</span>;
  const min = Math.min(...values, 0), max = Math.max(...values, 1);
  const x = (i: number) => 2 + (i * (width - 4)) / (values.length - 1);
  const y = (v: number) => height - 2 - ((v - min) / (max - min || 1)) * (height - 4);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const trend = values[values.length - 1] - values[0];
  const color = trend > 1 ? p.bad : trend < -1 ? p.ok : p.muted;
  return (
    <svg width={width} height={height} role="img" aria-label={`Delay trend over last ${values.length} stops: ${values.map((v) => v.toFixed(0)).join(", ")} minutes`}>
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.4} fill={color} />
    </svg>
  );
}

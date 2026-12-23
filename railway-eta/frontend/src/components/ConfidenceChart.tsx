import { Area, Bar, CartesianGrid, ComposedChart, ErrorBar, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { EtaResponse } from "../types";
import { usePalette } from "./ui";

export function ConfidenceChart({ eta }: { eta: EtaResponse }) {
  const p = usePalette();
  const data = eta.stops.map((s) => ({
    name: s.stationCode, p10: s.p10DelayMin, band: +(s.p90DelayMin - s.p10DelayMin).toFixed(2), p50: s.predictedDelayMin,
    err: [+(s.predictedDelayMin - s.p10DelayMin).toFixed(2), +(s.p90DelayMin - s.predictedDelayMin).toFixed(2)],
    p90: s.p90DelayMin,
  }));
  if (!data.length) return <p className="card px-4 py-6 text-sm text-muted">The train has reached its final station.</p>;
  return (
    <figure className="card p-4">
      <figcaption className="mb-2 text-sm font-medium">Delay across the remaining route (P50 with P10–P90 band)</figcaption>
      <div className="h-64" role="img" aria-label="Chart of predicted delay in minutes per upcoming station with an uncertainty band">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid stroke={p.line} strokeDasharray="3 3" />
            <XAxis dataKey="name" stroke={p.muted} tick={{ fontSize: 12 }} />
            <YAxis stroke={p.muted} tick={{ fontSize: 12 }} unit=" m" />
            <Tooltip contentStyle={{ background: p.panel, border: `1px solid ${p.line}`, color: p.ink, fontSize: 13 }}
                     formatter={(v: unknown, n: string) => (n === "band" ? [null, null] as never : [`${Number(v).toFixed(1)} min`, n === "p10" ? "P10" : "P50"])} />
            <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v: string) => (v === "band" ? "P10–P90 band" : v === "p50" ? "P50 delay" : "")} />
            <Area type="monotone" dataKey="p10" stackId="b" stroke="none" fill="transparent" legendType="none" />
            <Area type="monotone" dataKey="band" stackId="b" stroke="none" fill={p.accent} fillOpacity={0.22} />
            <Bar dataKey="p50" fill={p.accent} fillOpacity={0.85} barSize={20} radius={[3, 3, 0, 0]}>
              <ErrorBar dataKey="err" width={5} strokeWidth={2} stroke={p.ink} />
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

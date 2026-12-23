import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAccuracy } from "../hooks/queries";
import { useEta } from "../hooks/useEta";
import { useUi } from "../store/ui";
import { TrainSelect } from "./TrainDetail";
import { EmptyState, ErrorState, Skeleton, usePalette } from "./ui";

export function AccuracyPanel() {
  const id = useUi((s) => s.selectedTrainId);
  const acc = useAccuracy(id);
  const { data: eta } = useEta(id);
  const p = usePalette();

  const series = useMemo(() => {
    let se = 0, ae = 0;
    return (acc.data ?? []).map((r, i) => {
      se += r.errorMin ** 2; ae += Math.abs(r.errorMin);
      return { code: r.stationCode, forecast: r.forecastDelayMin, actual: r.actualDelayMin, mae: +(ae / (i + 1)).toFixed(2), rmse: +Math.sqrt(se / (i + 1)).toFixed(2) };
    });
  }, [acc.data]);

  const drivers = useMemo(() => {
    const sum: Record<string, number> = {};
    eta?.stops.forEach((s) => Object.entries(s.contributions ?? {}).forEach(([k, v]) => { sum[k] = (sum[k] ?? 0) + v; }));
    return Object.entries(sum).map(([name, value]) => ({ name, value: +value.toFixed(2) })).sort((a, b) => b.value - a.value);
  }, [eta]);

  if (!id) return <EmptyState title="Select a train" hint="Accuracy compares each stop's last forecast with the arrival that followed." action={<TrainSelect />} />;
  const last = series[series.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3"><h2 className="font-display text-2xl font-semibold">Accuracy and drivers – {id}</h2><TrainSelect /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4" aria-label="Forecast versus actual">
          <h3 className="mb-1 text-sm font-medium">Forecast vs actual delay at completed stops</h3>
          {acc.error ? <ErrorState message={(acc.error as Error).message} onRetry={() => acc.refetch()} /> : acc.isLoading ? <Skeleton className="h-56" />
            : series.length === 0 ? <p className="py-10 text-center text-sm text-muted">No completed stops with a recorded forecast yet. This fills in as the train arrives at stations.</p> : (
            <>
              <p className="num mb-2 text-sm text-muted">Rolling MAE <strong className="text-ink">{last.mae.toFixed(2)} min</strong> · RMSE <strong className="text-ink">{last.rmse.toFixed(2)} min</strong> over {series.length} stops</p>
              <div className="h-56" role="img" aria-label="Forecast versus actual delay with rolling error">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={series} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke={p.line} strokeDasharray="3 3" />
                    <XAxis dataKey="code" stroke={p.muted} tick={{ fontSize: 12 }} /><YAxis stroke={p.muted} tick={{ fontSize: 12 }} unit=" m" />
                    <Tooltip contentStyle={{ background: p.panel, border: `1px solid ${p.line}`, color: p.ink, fontSize: 13 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line dataKey="forecast" name="Forecast" stroke={p.accent} strokeWidth={2} dot={{ r: 3 }} />
                    <Line dataKey="actual" name="Actual" stroke={p.ink} strokeWidth={2} dot={{ r: 3 }} />
                    <Line dataKey="mae" name="Rolling MAE" stroke={p.warn} strokeDasharray="4 3" dot={false} />
                    <Line dataKey="rmse" name="Rolling RMSE" stroke={p.bad} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </section>

        <section className="card p-4" aria-label="What is driving the forecast">
          <h3 className="mb-1 text-sm font-medium">What is driving the forecast</h3>
          <p className="mb-2 text-xs text-muted">Minutes added (right) or recovered (left) across the remaining stops, from the P50 model's feature contributions.</p>
          {!eta ? <Skeleton className="h-56" /> : drivers.length === 0 ? <p className="py-10 text-center text-sm text-muted">No remaining stops.</p> : (
            <div className="h-64" role="img" aria-label="Bar chart of delay drivers">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={drivers} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke={p.line} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" stroke={p.muted} tick={{ fontSize: 12 }} unit=" m" />
                  <YAxis type="category" dataKey="name" width={150} stroke={p.muted} tick={{ fontSize: 12 }} />
                  <Tooltip contentStyle={{ background: p.panel, border: `1px solid ${p.line}`, color: p.ink, fontSize: 13 }} formatter={(v: unknown) => `${Number(v).toFixed(2)} min`} />
                  <Bar dataKey="value" radius={2}>{drivers.map((d) => <Cell key={d.name} fill={d.value >= 0 ? p.bad : p.ok} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

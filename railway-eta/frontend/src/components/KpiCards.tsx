import type { TrainSummary } from "../types";
import { cx } from "./ui";

export function KpiCards({ trains, loading }: { trains: TrainSummary[] | undefined; loading: boolean }) {
  const live = trains?.filter((t) => t.status !== "STALE") ?? [];
  const avg = live.length ? live.reduce((a, t) => a + t.delayMin, 0) / live.length : 0;
  const onTime = trains?.length ? Math.round((trains.filter((t) => t.status === "ON_TIME").length / trains.length) * 100) : 0;
  const stale = trains?.filter((t) => t.status === "STALE").length ?? 0;
  const items = [
    { label: "Active trains", value: trains ? String(trains.length) : "–", tone: "" },
    { label: "Average corridor delay", value: trains ? `${avg.toFixed(1)} min` : "–", tone: avg > 10 ? "text-bad" : avg > 2 ? "text-warn" : "text-ok" },
    { label: "On time", value: trains ? `${onTime}%` : "–", tone: onTime >= 80 ? "text-ok" : onTime >= 50 ? "text-warn" : "text-bad" },
    { label: "Stale telemetry", value: trains ? String(stale) : "–", tone: stale ? "text-warn" : "text-ok" },
  ];
  return (
    <section aria-label="Corridor key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="card px-4 py-3">
          <p className="label">{k.label}</p>
          <p className={cx("num font-display text-3xl font-semibold leading-tight", loading ? "opacity-40" : k.tone)}>{k.value}</p>
        </div>
      ))}
    </section>
  );
}

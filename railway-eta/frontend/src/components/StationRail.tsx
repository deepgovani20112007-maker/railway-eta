import { addMin, driverTone, fmtDelta, fmtTime } from "../lib/format";
import type { Corridor, EtaResponse, TrainSummary } from "../types";
import { cx } from "./ui";

export function DriverChip({ label }: { label: string }) {
  return <span className={cx("inline-block rounded border px-2 py-0.5 text-xs font-medium", driverTone(label))}>{label}</span>;
}

const GRID = "md:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))_minmax(0,1.5fr)]";

export function StationRail({ eta, corridor, summary, flash }: {
  eta: EtaResponse; corridor: Corridor; summary?: TrainSummary; flash: Set<number>;
}) {
  const completed = new Map(eta.completedStops.map((c) => [c.stationSeq, c]));
  const upcoming = new Map(eta.stops.map((s) => [s.stationSeq, s]));
  return (
    <div className="card">
      <div className={cx("hidden gap-3 border-b border-line px-4 py-2 pl-12 text-xs text-muted md:grid", GRID)} aria-hidden="true">
        <span>Station</span><span>Scheduled</span><span>P50 ETA</span><span>P10 – P90</span><span>vs. last update</span><span>Main driver</span>
      </div>
      <ol className="relative">
        {corridor.stations.map((st, i) => {
          const done = completed.get(st.seq);
          const up = upcoming.get(st.seq);
          const isCurrent = st.seq === eta.currentStationSeq;
          const last = i === corridor.stations.length - 1;
          const dot = isCurrent ? "bg-accent" : done ? "bg-ok" : "bg-line";
          return (
            <li key={st.code} aria-current={isCurrent ? "location" : undefined}
                className={cx("relative grid gap-x-3 gap-y-1 border-b border-line/50 px-4 py-2.5 pl-12 last:border-0", GRID,
                  up && flash.has(st.seq) && "animate-flash", isCurrent && "bg-accent/5")}>
              {!last && <span className={cx("absolute left-[22px] top-7 h-full w-0.5", done || isCurrent ? "bg-ok/50" : "bg-line")} aria-hidden="true" />}
              <span className="absolute left-4 top-3.5 flex h-4 w-4 items-center justify-center" aria-hidden="true">
                {isCurrent && <span className="absolute h-4 w-4 animate-ring rounded-full bg-accent" />}
                <span className={cx("relative h-3 w-3 rounded-full border-2 border-panel", dot)} />
              </span>

              <div>
                <p className={cx("font-display text-lg font-semibold leading-tight", !done && !isCurrent && !up && "text-muted")}>{st.name}</p>
                <p className="text-xs text-muted">
                  {isCurrent ? (summary?.atStation ?? true ? "Train is at this station" : "Last station passed")
                    : done ? `Arrived ${fmtTime(done.actualArrival)}` : "Upcoming"}
                </p>
              </div>

              {done && !isCurrent && (
                <p className="num text-sm text-muted md:col-span-5">
                  Scheduled {fmtTime(done.scheduledArrival)} · actual {fmtTime(done.actualArrival)} · {fmtDelta(done.delayMin)}
                </p>
              )}
              {isCurrent && (
                <p className="num text-sm md:col-span-5">
                  Current delay <strong>{fmtDelta(eta.currentDelayMin)}</strong>
                  {summary && <span className="text-muted"> · gap to train ahead {summary.precedingTrainGapMin.toFixed(1)} min</span>}
                </p>
              )}
              {up && (
                <>
                  <p className="num text-sm"><span className="label md:hidden">Scheduled </span>{fmtTime(up.scheduledArrival)}</p>
                  <p className="num text-sm font-semibold"><span className="label font-normal md:hidden">P50 </span>{fmtTime(up.etaIso)}
                    <span className="ml-1 text-xs font-normal text-muted">({fmtDelta(up.predictedDelayMin)})</span></p>
                  <p className="num text-sm text-muted"><span className="label md:hidden">P10–P90 </span>
                    {fmtTime(addMin(up.scheduledArrival, up.p10DelayMin))} – {fmtTime(addMin(up.scheduledArrival, up.p90DelayMin))}</p>
                  <p className={cx("num text-sm font-medium", up.deltaVsPrevTickMin >= 2 ? "text-bad" : up.deltaVsPrevTickMin <= -2 ? "text-ok" : "text-muted")}>
                    <span className="label font-normal md:hidden">vs. last </span>{fmtDelta(up.deltaVsPrevTickMin)}</p>
                  <div><DriverChip label={up.primaryDelayDriver} /></div>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCorridor, useTrains } from "../hooks/queries";
import { useUi } from "../store/ui";
import type { Corridor, Status, TrainSummary } from "../types";
import { EmptyState, ErrorState, Skeleton, cx, usePalette } from "./ui";

function useColors() {
  const p = usePalette();
  return (s: Status) => (s === "ON_TIME" ? p.ok : s === "MINOR_DELAY" ? p.warn : s === "SEVERE_DELAY" ? p.bad : p.muted);
}

/** Position of a train in km along the corridor. */
function kmOf(t: TrainSummary, c: Corridor): number {
  const a = c.stations[t.stationSeq], b = c.stations[t.stationSeq + 1];
  if (!a) return 0;
  return b && !t.atStation ? a.cumKm + (b.cumKm - a.cumKm) * t.segmentFraction : a.cumKm;
}

function Schematic({ corridor, trains }: { corridor: Corridor; trains: TrainSummary[] }) {
  const p = usePalette();
  const color = useColors();
  const { select, rules } = useUi();
  const W = 1180, PAD = 56, Y = 150;
  const total = corridor.stations[corridor.stations.length - 1].cumKm;
  const x = (km: number) => PAD + (km / total) * (W - PAD * 2);
  const placed = trains.map((t) => ({ t, km: kmOf(t, corridor) })).sort((a, b) => a.km - b.km);

  return (
    <div className="card overflow-x-auto p-2">
      <svg viewBox={`0 0 ${W} 300`} width={W} height={300} role="img"
           aria-label="Linear corridor diagram with train positions and headway gaps" className="min-w-[1000px]">
        <line x1={x(0)} x2={x(total)} y1={Y} y2={Y} stroke={p.line} strokeWidth={6} strokeLinecap="round" />
        {corridor.stations.map((s, i) => (
          <g key={s.code}>
            <circle cx={x(s.cumKm)} cy={Y} r={6} fill={p.panel} stroke={p.muted} strokeWidth={2} />
            <text x={x(s.cumKm)} y={i % 2 ? Y + 30 : Y - 22} textAnchor="middle" fontSize={12} fill={p.muted}>{s.name}</text>
          </g>
        ))}
        {placed.slice(0, -1).map(({ t, km }, i) => {
          const ahead = placed[i + 1];
          const tight = t.precedingTrainGapMin < rules.headwayThreshold;
          const mid = x((km + ahead.km) / 2);
          return (
            <g key={`gap-${t.trainId}`}>
              <line x1={x(km)} x2={x(ahead.km)} y1={Y + 64} y2={Y + 64} stroke={tight ? p.bad : p.muted} strokeWidth={tight ? 3 : 1.5} strokeDasharray={tight ? undefined : "4 3"} />
              <text x={mid} y={Y + 82} textAnchor="middle" fontSize={11} fill={tight ? p.bad : p.muted}>
                {t.precedingTrainGapMin.toFixed(0)} min{tight ? " – tight headway" : ""}
              </text>
            </g>
          );
        })}
        {placed.map(({ t, km }, i) => {
          const up = i % 2 === 0;
          const ty = up ? Y - 70 - (i % 4 === 0 ? 0 : 0) : Y + 36;
          const c = color(t.stale ? "STALE" : t.status);
          return (
            <g key={t.trainId} transform={`translate(${x(km)},0)`} className="cursor-pointer" tabIndex={0} role="button"
               aria-label={`${t.trainId}, delay ${t.delayMin.toFixed(0)} minutes`} onClick={() => select(t.trainId, "detail")}
               onKeyDown={(e) => { if (e.key === "Enter") select(t.trainId, "detail"); }}>
              <line y1={up ? ty + 22 : Y} y2={up ? Y : ty} stroke={c} strokeWidth={2} />
              <rect x={-30} y={ty} width={60} height={22} rx={4} fill={p.panel} stroke={c} strokeWidth={2} />
              <text y={ty + 15} textAnchor="middle" fontSize={12} fontWeight={600} fill={p.ink}>{t.trainId}</text>
              <circle cy={Y} r={5} fill={c} />
            </g>
          );
        })}
      </svg>
      <p className="px-2 pb-1 text-xs text-muted">Positions are proportional to distance. Dashed brackets show the time gap to the train ahead; red means below the {rules.headwayThreshold} min headway rule.</p>
    </div>
  );
}

function GeoMap({ corridor, trains }: { corridor: Corridor; trains: TrainSummary[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const select = useUi((s) => s.select);
  const color = useColors();
  const p = usePalette();

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors", maxZoom: 18 }).addTo(m);
    const pts = corridor.stations.map((s) => [s.lat, s.lon] as [number, number]);
    L.polyline(pts, { color: p.muted, weight: 4, opacity: 0.8 }).addTo(m);
    corridor.stations.forEach((s) => L.circleMarker([s.lat, s.lon], { radius: 4, color: p.muted, fillColor: p.panel, fillOpacity: 1, weight: 2 })
      .bindTooltip(s.name, { direction: "top" }).addTo(m));
    m.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; layer.current = null; };
  }, [corridor, p.muted, p.panel]);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    trains.forEach((t) => {
      const a = corridor.stations[t.stationSeq], b = corridor.stations[t.stationSeq + 1];
      if (!a) return;
      const f = b && !t.atStation ? t.segmentFraction : 0;
      const pos: [number, number] = b ? [a.lat + (b.lat - a.lat) * f, a.lon + (b.lon - a.lon) * f] : [a.lat, a.lon];
      const c = color(t.stale ? "STALE" : t.status);
      L.circleMarker(pos, { radius: 9, color: p.panel, weight: 2, fillColor: c, fillOpacity: 1 })
        .bindTooltip(`${t.trainId} · ${t.delayMin.toFixed(0)} min delay`, { direction: "top" })
        .on("click", () => select(t.trainId, "detail")).addTo(g);
    });
  }, [trains, corridor, color, select, p.panel]);

  return <div ref={el} className="card h-[460px] w-full overflow-hidden" role="application" aria-label="Map of train positions" />;
}

export function CorridorMap() {
  const corridor = useCorridor();
  const trains = useTrains();
  const [mode, setMode] = useState<"schematic" | "geo">("schematic");
  const list = useMemo(() => trains.data ?? [], [trains.data]);

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Map type" className="inline-flex rounded border border-line p-0.5">
        {(["schematic", "geo"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                  className={cx("rounded px-3 py-1 text-sm", mode === m ? "bg-accent text-bg" : "text-muted hover:text-ink")}>
            {m === "schematic" ? "Schematic corridor" : "Geo map"}
          </button>
        ))}
      </div>
      {corridor.error ? <ErrorState message={(corridor.error as Error).message} onRetry={() => corridor.refetch()} />
        : !corridor.data || trains.isLoading ? <Skeleton className="h-72" />
        : list.length === 0 ? <EmptyState title="No trains to draw" hint="Positions appear as soon as telemetry arrives." />
        : mode === "schematic" ? <Schematic corridor={corridor.data} trains={list} /> : <GeoMap corridor={corridor.data} trains={list} />}
    </div>
  );
}

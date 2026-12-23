import { useEffect, useMemo, useRef } from "react";
import { useTrains } from "../hooks/queries";
import { useNow } from "../hooks/useNow";
import { ageText, fmtDelta } from "../lib/format";
import { useUi, type SortKey, type StatusFilter } from "../store/ui";
import type { Status, TrainSummary } from "../types";
import { KpiCards } from "./KpiCards";
import { Sparkline } from "./Sparkline";
import { EmptyState, ErrorState, Skeleton, StatusBadge, cx } from "./ui";

const STATUS_ORDER: Record<Status, number> = { SEVERE_DELAY: 3, MINOR_DELAY: 2, STALE: 1, ON_TIME: 0 };

export function CorridorBoard() {
  const { data, isLoading, error, refetch } = useTrains();
  const { search, setSearch, statusFilter, setStatusFilter, sort, toggleSort, select, selectedTrainId } = useUi();
  const now = useNow(1000);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (data ?? []).filter((t) =>
      (statusFilter === "ALL" || t.status === statusFilter) &&
      (!q || [t.trainId, t.corridorId, t.stationName, t.nextStationName ?? ""].some((v) => v.toLowerCase().includes(q))));
    const dir = sort.dir === "asc" ? 1 : -1;
    const val = (t: TrainSummary): number | string => {
      switch (sort.key) {
        case "trainId": return t.trainId;
        case "stationSeq": return t.stationSeq;
        case "status": return STATUS_ORDER[t.status];
        case "predictedFinalDelayMin": return t.predictedFinalDelayMin ?? -1;
        default: return t.delayMin;
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number)) * dir;
    });
  }, [data, search, statusFilter, sort]);

  const Th = ({ k, children, className }: { k?: SortKey; children: string; className?: string }) => (
    <th scope="col" className={cx("px-3 py-2 text-left text-xs font-medium text-muted", className)}
        aria-sort={k && sort.key === k ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
      {k ? (
        <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => toggleSort(k)}>
          {children}<span aria-hidden="true">{sort.key === k ? (sort.dir === "asc" ? "▲" : "▼") : ""}</span>
        </button>
      ) : children}
    </th>
  );

  return (
    <div className="space-y-4">
      <KpiCards trains={data} loading={isLoading} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="train-search">Search trains</label>
        <input id="train-search" ref={searchRef} className="field w-full sm:w-72" placeholder="Search train, corridor or station  ( / )"
               value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="sr-only" htmlFor="status-filter">Filter by status</label>
        <select id="status-filter" className="field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
          <option value="ALL">All statuses</option>
          <option value="ON_TIME">On Time</option>
          <option value="MINOR_DELAY">Minor Delay</option>
          <option value="SEVERE_DELAY">Severe Delay</option>
          <option value="STALE">Stale</option>
        </select>
        <span className="label ml-auto">{rows.length} of {data?.length ?? 0} trains</span>
      </div>

      {error ? <ErrorState message={(error as Error).message} onRetry={() => refetch()} /> : isLoading ? (
        <div className="card space-y-3 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
      ) : !data || data.length === 0 ? (
        <EmptyState title="No trains reporting yet" hint="Send telemetry to POST /api/trains/telemetry, or enable the demo simulator in the gateway." />
      ) : rows.length === 0 ? (
        <EmptyState title="No trains match your filters" hint="Try a different search term or clear the status filter."
          action={<button className="btn" onClick={() => { setSearch(""); setStatusFilter("ALL"); }}>Clear filters</button>} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <caption className="sr-only">Active trains. Press Enter on a row to open its forecast.</caption>
            <thead className="border-b border-line">
              <tr>
                <Th k="trainId">Train</Th><Th>Corridor</Th><Th k="stationSeq">Current station</Th>
                <Th k="status">Status</Th><Th k="delayMin" className="text-right">Delay</Th>
                <Th>Last 5 stops</Th><Th k="predictedFinalDelayMin" className="text-right">Forecast at terminus</Th>
                <Th className="text-right">Last ping</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const parsedTs = Date.parse(t.lastReceivedAt);
                const age = Number.isFinite(parsedTs) ? Math.max(0, (now - parsedTs) / 1000) : t.secondsSinceLastPing;
                const status: Status = t.stale || (Number.isFinite(age) && age > 180) ? "STALE" : t.status;
                return (
                  <tr key={t.trainId} tabIndex={0} onClick={() => select(t.trainId, "detail")}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(t.trainId, "detail"); } }}
                      aria-label={`${t.trainId}, ${t.stationName}, ${status}`}
                      className={cx("cursor-pointer border-b border-line/60 last:border-0 hover:bg-panel2", selectedTrainId === t.trainId && "bg-panel2")}>
                    <td className="px-3 py-2 font-display text-base font-semibold">{t.trainId}</td>
                    <td className="px-3 py-2 text-muted">{t.corridorId}</td>
                    <td className="px-3 py-2">{t.atStation ? "At " : "Past "}{t.stationName}
                      {t.nextStationName && <span className="block text-xs text-muted">next {t.nextStationName}</span>}</td>
                    <td className="px-3 py-2"><StatusBadge status={status} /></td>
                    <td className="num px-3 py-2 text-right font-medium">{fmtDelta(t.delayMin)}</td>
                    <td className="px-3 py-2"><Sparkline values={t.recentDelays} /></td>
                    <td className="num px-3 py-2 text-right">
                      {t.predictedFinalDelayMin == null ? "–" : fmtDelta(t.predictedFinalDelayMin)}
                      {t.forecastSource === "NAIVE_FALLBACK" && <span className="ml-1 text-xs text-warn" title="Naive fallback estimate">naive</span>}
                    </td>
                    <td className={cx("num px-3 py-2 text-right text-xs", status === "STALE" ? "font-medium text-warn" : "text-muted")}>{ageText(age)} ago</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

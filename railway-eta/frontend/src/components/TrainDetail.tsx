import { useCorridor, useTrains } from "../hooks/queries";
import { useEta, useEtaDiff } from "../hooks/useEta";
import { useNow } from "../hooks/useNow";
import { ageText, fmtDelta } from "../lib/format";
import { exportCsv, exportJson } from "../lib/export";
import { useUi } from "../store/ui";
import { ConfidenceChart } from "./ConfidenceChart";
import { StationRail } from "./StationRail";
import { Banner, EmptyState, ErrorState, Skeleton, StatusBadge, cx } from "./ui";

const STREAM_LABEL = { idle: "Idle", live: "Live stream", reconnecting: "Reconnecting…", polling: "Polling every 15 s" } as const;

export function TrainSelect({ id = "train-select" }: { id?: string }) {
  const { data } = useTrains();
  const { selectedTrainId, select } = useUi();
  return (
    <>
      <label htmlFor={id} className="sr-only">Train</label>
      <select id={id} className="field" value={selectedTrainId ?? ""} onChange={(e) => select(e.target.value || null)}>
        <option value="">Select a train…</option>
        {data?.map((t) => <option key={t.trainId} value={t.trainId}>{t.trainId} – {t.stationName}</option>)}
      </select>
    </>
  );
}

export function TrainDetail() {
  const id = useUi((s) => s.selectedTrainId);
  const trains = useTrains();
  const corridor = useCorridor();
  const { data: eta, isLoading, error, refetch, stream } = useEta(id);
  const flash = useEtaDiff(eta);
  const now = useNow(1000);
  const summary = trains.data?.find((t) => t.trainId === id);

  if (!id) {
    return <EmptyState title="No train selected" hint="Pick a train from the board, or choose one here." action={<TrainSelect />} />;
  }
  const parsedTs = summary ? Date.parse(summary.lastReceivedAt) : NaN;
  const age = Number.isFinite(parsedTs) ? Math.max(0, (now - parsedTs) / 1000) : NaN;
  const stale = summary ? summary.stale || (Number.isFinite(age) && age > 180) : false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-3xl font-semibold">{id}</h2>
        {summary && <StatusBadge status={stale ? "STALE" : summary.status} />}
        <span className={cx("rounded border px-2 py-0.5 text-xs", stream === "live" ? "border-ok/50 text-ok" : "border-warn/50 text-warn")}>
          {STREAM_LABEL[stream]}
        </span>
        <span className={cx("num text-sm", stale ? "font-medium text-warn" : "text-muted")} aria-live="off">
          {summary && Number.isFinite(age) ? `Last ping ${ageText(age)} ago` : "Last ping –"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <TrainSelect />
          <button className="btn" disabled={!eta} onClick={() => eta && exportCsv(eta)}>Export CSV</button>
          <button className="btn" disabled={!eta} onClick={() => eta && exportJson(eta)}>Export JSON</button>
        </div>
      </div>

      {eta?.source === "NAIVE_FALLBACK" && (
        <Banner tone="warn">The ML forecast service is not responding. Showing a simple carry-forward estimate instead of LightGBM; bands are wider than usual.</Banner>
      )}
      {stale && <Banner tone="bad">No telemetry for {ageText(age)}. These figures are projections from the last known position.</Banner>}

      {error ? <ErrorState message={(error as Error).message} onRetry={() => refetch()} /> : isLoading || !eta || !corridor.data ? (
        <div className="card space-y-3 p-4">{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : (
        <>
          <p className="text-sm text-muted">
            Delay now <strong className="num text-ink">{fmtDelta(eta.currentDelayMin)}</strong> · weather level {eta.weatherSeverity}
            · gap to train ahead <span className="num">{eta.precedingTrainGapMin.toFixed(1)} min</span>
            {eta.modelVersion && <> · model {eta.modelVersion}</>}
          </p>
          <StationRail eta={eta} corridor={corridor.data} summary={summary} flash={flash} />
          <ConfidenceChart eta={eta} />
        </>
      )}
    </div>
  );
}

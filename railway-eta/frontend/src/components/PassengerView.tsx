import { useEta } from "../hooks/useEta";
import { useTrains } from "../hooks/queries";
import { useNow } from "../hooks/useNow";
import { ageText, fmtTime, addMin, plainReason } from "../lib/format";
import { useUi } from "../store/ui";
import { TrainSelect } from "./TrainDetail";
import { Banner, EmptyState, ErrorState, Skeleton, cx } from "./ui";

export function PassengerView() {
  const id = useUi((s) => s.selectedTrainId);
  const trains = useTrains();
  const { data: eta, isLoading, error, refetch } = useEta(id);
  const now = useNow(1000);
  const summary = trains.data?.find((t) => t.trainId === id);

  if (!id) return <EmptyState title="Which train are you on?" hint="Choose your train to see when it reaches each stop." action={<TrainSelect />} />;
  if (error) return <ErrorState message={(error as Error).message} onRetry={() => refetch()} />;
  if (isLoading || !eta) return <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;

  const parsedTs = summary ? Date.parse(summary.lastReceivedAt) : NaN;
  const age = Number.isFinite(parsedTs) ? Math.max(0, (now - parsedTs) / 1000) : summary?.secondsSinceLastPing ?? 0;
  const stale = summary ? summary.stale || (Number.isFinite(age) && age > 180) : false;
  const next = eta.stops[0];
  const mins = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - now) / 60000));
  const late = Math.round(eta.currentDelayMin);
  const status = late <= 2 ? "Running on time" : `Running about ${late} minutes late`;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center gap-3"><h2 className="font-display text-2xl font-semibold">Train {id}</h2><TrainSelect /></div>
      {stale && <Banner tone="warn">Live tracking is paused. Last update {ageText(age)} ago, so times below may change.</Banner>}
      {eta.source === "NAIVE_FALLBACK" && <Banner tone="info">Times are approximate right now.</Banner>}

      {!next ? (
        <EmptyState title="This train has reached its final stop" />
      ) : (
        <section className="card p-5" aria-live="polite">
          <p className="label">Next stop</p>
          <h3 className="font-display text-3xl font-semibold">{next.stationName}</h3>
          <p className="num mt-2 font-display text-6xl font-bold leading-none text-accent">{mins(next.etaIso)}<span className="ml-2 text-2xl font-medium text-muted">min</span></p>
          <p className="mt-3 text-lg">Expected at <strong className="num">{fmtTime(next.etaIso)}</strong></p>
          <p className="num text-sm text-muted">Most likely between {fmtTime(addMin(next.scheduledArrival, next.p10DelayMin))} and {fmtTime(addMin(next.scheduledArrival, next.p90DelayMin))}. Scheduled {fmtTime(next.scheduledArrival)}.</p>
          <p className={cx("mt-3 rounded border px-3 py-2 text-sm font-medium", late <= 2 ? "border-ok/50 bg-ok/10 text-ok" : late <= 10 ? "border-warn/50 bg-warn/10 text-warn" : "border-bad/50 bg-bad/10 text-bad")}>
            {status}. {plainReason(next.primaryDelayDriver)}
          </p>
        </section>
      )}

      {eta.stops.length > 1 && (
        <section aria-label="Following stops" className="space-y-2">
          {eta.stops.slice(1).map((s) => (
            <div key={s.stationCode} className="card flex items-center justify-between px-4 py-3">
              <div><p className="font-display text-lg font-semibold leading-tight">{s.stationName}</p><p className="num text-xs text-muted">Scheduled {fmtTime(s.scheduledArrival)}</p></div>
              <div className="text-right"><p className="num font-display text-2xl font-semibold">{fmtTime(s.etaIso)}</p><p className="num text-xs text-muted">in {mins(s.etaIso)} min</p></div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

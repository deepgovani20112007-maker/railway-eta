import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useCorridor, useMute, useSendTelemetry, useTrains, useWhatIf } from "../hooks/queries";
import { useEta } from "../hooks/useEta";
import { WEATHER_LABEL, fmtDelta } from "../lib/format";
import { useUi } from "../store/ui";
import type { TelemetryPayload, WhatIfRequest } from "../types";
import { TrainSelect } from "./TrainDetail";
import { Banner, EmptyState, Skeleton, Spinner, cx, usePalette } from "./ui";

export function Simulator() {
  const id = useUi((s) => s.selectedTrainId);
  const mutedTrains = useUi((s) => s.mutedTrains);
  const setTrainMuted = useUi((s) => s.setTrainMuted);
  const trains = useTrains();
  const corridor = useCorridor();
  const { data: eta } = useEta(id);
  const summary = trains.data?.find((t) => t.trainId === id);
  const send = useSendTelemetry();
  const mute = useMute();
  const p = usePalette();

  const [weather, setWeather] = useState(0);
  const [gap, setGap] = useState(10);
  const [hold, setHold] = useState(0);
  const syncedIdRef = useRef<string | null>(null);
  const muted = id ? !!mutedTrains[id] : false;
  const resetSend = send.reset;
  const resetMute = mute.reset;

  useEffect(() => {
    syncedIdRef.current = null;
    resetSend();
    resetMute();
  }, [id, resetSend, resetMute]);

  useEffect(() => {
    if (id && summary && syncedIdRef.current !== id) {
      setWeather(summary.weatherSeverity);
      setGap(Math.round(summary.precedingTrainGapMin));
      setHold(0);
      syncedIdRef.current = id;
    }
  }, [id, summary]);

  const scenario = useMemo<WhatIfRequest>(() => ({ weatherSeverity: weather, precedingTrainGapMin: gap, holdMin: hold }), [weather, gap, hold]);
  const whatIf = useWhatIf(id, scenario, eta?.lastEventId);

  if (!id) return <EmptyState title="Choose a train to simulate" hint="The simulator sends events through the same endpoint a real feed would use." action={<TrainSelect />} />;
  if (!summary || !corridor.data) return <Skeleton className="h-64" />;

  const lastSeq = corridor.data.stations.length - 1;
  const atTerminus = summary.stationSeq >= lastSeq;
  const base = whatIf.data?.baseline.stops ?? [];
  const scen = whatIf.data?.scenario.stops ?? [];
  const rows = base.map((b, i) => ({ code: b.stationCode, baseline: b.predictedDelayMin, scenario: scen[i]?.predictedDelayMin ?? b.predictedDelayMin }));

  const payload = (type: TelemetryPayload["eventType"]): TelemetryPayload => {
    const nextSeq = Math.min(summary.stationSeq + 1, lastSeq);
    const seq = type === "STATION_ARRIVAL" ? nextSeq : summary.stationSeq;
    const st = corridor.data.stations[seq] ?? corridor.data.stations[0];
    return {
      trainId: id, eventType: type, stationSeq: seq,
      lat: type === "STATION_ARRIVAL" ? st.lat : summary.lat ?? st.lat, lon: type === "STATION_ARRIVAL" ? st.lon : summary.lon ?? st.lon,
      delayMin: Math.min(720, Math.max(0, summary.delayMin + hold)), weatherSeverity: weather, precedingTrainGapMin: gap,
    };
  };
  const dirty = weather !== summary.weatherSeverity || gap !== Math.round(summary.precedingTrainGapMin) || hold !== 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl font-semibold">What-if sandbox</h2><TrainSelect id="sim-train" />
        <span className="text-sm text-muted">Live: {summary.stationName}, {fmtDelta(summary.delayMin)}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <section className="card space-y-4 p-4" aria-label="Scenario controls">
          <fieldset>
            <legend className="label mb-1">Weather</legend>
            <div className="grid grid-cols-4 gap-1">
              {WEATHER_LABEL.map((w, i) => (
                <button key={w} aria-pressed={weather === i} onClick={() => setWeather(i)}
                        className={cx("rounded border px-2 py-1.5 text-sm", weather === i ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-ink")}>{w}</button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="gap" className="label flex justify-between"><span>Gap to train ahead</span><span className="num text-ink">{gap} min</span></label>
            <input id="gap" type="range" min={0} max={30} value={gap} onChange={(e) => setGap(+e.target.value)} className="w-full accent-[rgb(var(--accent))]" />
          </div>
          <div>
            <label htmlFor="hold" className="label flex justify-between"><span>Hold at current station</span><span className="num text-ink">+{hold} min</span></label>
            <input id="hold" type="range" min={0} max={30} value={hold} onChange={(e) => setHold(+e.target.value)} className="w-full accent-[rgb(var(--accent))]" />
            <div className="mt-2 flex gap-2">
              <button className="btn" onClick={() => setHold(15)}>+15 min hold</button>
              <button className="btn" onClick={() => { setHold(0); setWeather(summary.weatherSeverity); setGap(Math.round(summary.precedingTrainGapMin)); }} disabled={!dirty}>Reset</button>
            </div>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <p className="label">Send to the live feed</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={send.isPending} onClick={() => send.mutate(payload("GPS_PING"), { onSuccess: () => setHold(0) })}>
                {send.isPending ? <Spinner /> : null} Send GPS ping
              </button>
              <button className="btn" disabled={send.isPending || atTerminus} onClick={() => send.mutate(payload("STATION_ARRIVAL"), { onSuccess: () => setHold(0) })}>Arrive at next station</button>
              <button className="btn" disabled={mute.isPending} onClick={() => mute.mutate({ id, muted: !muted }, { onSuccess: (r) => setTrainMuted(id, r.muted) })}>
                {muted ? "Resume demo feed" : "Silence demo feed"}
              </button>
            </div>
            {mute.isError && <Banner tone="bad">Could not update feed state: {(mute.error as Error).message}</Banner>}
            {atTerminus && <p className="text-xs text-muted">Train is at the final station; it will restart automatically when unmuted.</p>}
            {send.isError && <Banner tone="bad">Event rejected: {(send.error as Error).message}</Banner>}
            {send.isSuccess && <p className="text-sm text-ok" role="status">Event accepted. The board and forecast update automatically.</p>}
            {muted && <p className="text-xs text-muted">Feed silenced. The train turns Stale after 3 minutes without a ping.</p>}
          </div>
        </section>

        <section className="card p-4" aria-label="Scenario comparison">
          <div className="mb-2 flex items-center gap-2"><h3 className="text-sm font-medium">Predicted delay: baseline vs scenario</h3>{whatIf.isFetching && <Spinner />}</div>
          {whatIf.error ? <Banner tone="bad">{(whatIf.error as Error).message}</Banner> : !whatIf.data ? <Skeleton className="h-64" /> : rows.length === 0 ? (
            <p className="text-sm text-muted">No stops left to forecast.</p>
          ) : (
            <>
              <div className="h-56" role="img" aria-label="Line chart comparing baseline and scenario predicted delay per station">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rows} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke={p.line} strokeDasharray="3 3" />
                    <XAxis dataKey="code" stroke={p.muted} tick={{ fontSize: 12 }} /><YAxis stroke={p.muted} tick={{ fontSize: 12 }} unit=" m" />
                    <Tooltip contentStyle={{ background: p.panel, border: `1px solid ${p.line}`, color: p.ink, fontSize: 13 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line type="monotone" dataKey="baseline" name="Baseline" stroke={p.muted} strokeWidth={2} dot={false} strokeDasharray="5 4" />
                    <Line type="monotone" dataKey="scenario" name="Scenario" stroke={p.accent} strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 max-h-60 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th className="py-1">Station</th><th className="text-right">Baseline</th><th className="text-right">Scenario</th><th className="text-right">Change</th></tr></thead>
                  <tbody>
                    {rows.map((r) => { const d = r.scenario - r.baseline; return (
                      <tr key={r.code} className="border-t border-line/50">
                        <td className="py-1">{r.code}</td><td className="num text-right">{fmtDelta(r.baseline)}</td><td className="num text-right">{fmtDelta(r.scenario)}</td>
                        <td className={cx("num text-right font-medium", d > 0.5 ? "text-bad" : d < -0.5 ? "text-ok" : "text-muted")}>{fmtDelta(d)}</td>
                      </tr>); })}
                  </tbody>
                </table>
              </div>
              {whatIf.data.scenario.source === "NAIVE_FALLBACK" && <div className="mt-2"><Banner tone="warn">Scenario computed with the naive fallback because the ML service is unavailable.</Banner></div>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

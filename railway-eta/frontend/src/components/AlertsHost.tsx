import { useEffect } from "react";
import { useUi } from "../store/ui";
import { cx } from "./ui";

export function AlertsHost() {
  const { alerts, alertsOpen, setAlertsOpen, rules, setRules, acknowledge, dismiss, markToasted, clearAcknowledged, select } = useUi();
  const toasts = alerts.filter((a) => !a.toasted && !a.dismissed).slice(0, 3);
  const visible = alerts.filter((a) => !a.dismissed);

  useEffect(() => {
    const timers = toasts.map((a) => setTimeout(() => markToasted(a.id), 7000));
    return () => timers.forEach(clearTimeout);
  }, [toasts.map((a) => a.id).join(","), markToasted]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!alertsOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAlertsOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alertsOpen, setAlertsOpen]);

  return (
    <>
      <div className="pointer-events-none fixed right-3 top-16 z-40 flex w-[min(92vw,360px)] flex-col gap-2" aria-live="assertive">
        {toasts.map((a) => (
          <div key={a.id} className={cx("pointer-events-auto animate-toast rounded border bg-panel p-3 shadow-lg", a.kind === "delay" ? "border-bad/60" : "border-warn/60")}>
            <p className="text-sm font-medium">{a.message}</p>
            <div className="mt-2 flex gap-2">
              <button className="btn !py-1" onClick={() => { acknowledge(a.id); select(a.trainId, "detail"); }}>Open train</button>
              <button className="btn !py-1" onClick={() => acknowledge(a.id)}>Acknowledge</button>
              <button className="btn !py-1" onClick={() => dismiss(a.id)}>Dismiss</button>
            </div>
          </div>
        ))}
      </div>

      {alertsOpen && (
        <aside role="dialog" aria-modal="false" aria-label="Alerts" className="fixed inset-y-0 right-0 z-50 flex w-[min(100vw,380px)] flex-col border-l border-line bg-panel shadow-2xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-display text-xl font-semibold">Alerts</h2>
            <button className="btn !py-1" onClick={() => setAlertsOpen(false)} autoFocus>Close</button>
          </div>
          <div className="space-y-3 border-b border-line px-4 py-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={rules.enabled} onChange={(e) => setRules({ enabled: e.target.checked })} />Alerts on</label>
            <label className="flex items-center justify-between gap-2">Forecast delay at terminus at or above (min)
              <input type="number" min={1} max={120} className="field w-20" value={rules.delayThreshold} onChange={(e) => setRules({ delayThreshold: Math.max(1, +e.target.value || 1) })} /></label>
            <label className="flex items-center justify-between gap-2">Gap to train ahead below (min)
              <input type="number" min={1} max={60} className="field w-20" value={rules.headwayThreshold} onChange={(e) => setRules({ headwayThreshold: Math.max(1, +e.target.value || 1) })} /></label>
          </div>
          <ul className="flex-1 divide-y divide-line/60 overflow-y-auto">
            {visible.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">No alerts. Rules are checked every few seconds.</li>}
            {visible.map((a) => (
              <li key={a.id} className={cx("px-4 py-3", a.acknowledged && "opacity-60")}>
                <p className="text-sm font-medium">{a.message}</p>
                <p className="num text-xs text-muted">{new Date(a.ts).toLocaleTimeString()} {a.acknowledged && "· acknowledged"}</p>
                <div className="mt-2 flex gap-2">
                  <button className="btn !py-1" onClick={() => { select(a.trainId, "detail"); setAlertsOpen(false); }}>Open train</button>
                  {!a.acknowledged && <button className="btn !py-1" onClick={() => acknowledge(a.id)}>Acknowledge</button>}
                  <button className="btn !py-1" onClick={() => dismiss(a.id)}>Dismiss</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-line p-3"><button className="btn w-full" onClick={clearAcknowledged}>Clear handled alerts</button></div>
        </aside>
      )}
    </>
  );
}

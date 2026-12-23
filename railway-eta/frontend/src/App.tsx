import { lazy, Suspense, useEffect } from "react";
import { AlertsHost } from "./components/AlertsHost";
import { Banner, cx } from "./components/ui";
import { useCorridor, useTrains } from "./hooks/queries";
import { useAlertEngine } from "./hooks/useAlertEngine";
import { useUi } from "./store/ui";
import type { View } from "./types";

const AccuracyPanel = lazy(() => import("./components/AccuracyPanel").then((m) => ({ default: m.AccuracyPanel })));
const CorridorBoard = lazy(() => import("./components/CorridorBoard").then((m) => ({ default: m.CorridorBoard })));
const CorridorMap = lazy(() => import("./components/CorridorMap").then((m) => ({ default: m.CorridorMap })));
const PassengerView = lazy(() => import("./components/PassengerView").then((m) => ({ default: m.PassengerView })));
const Simulator = lazy(() => import("./components/Simulator").then((m) => ({ default: m.Simulator })));
const TrainDetail = lazy(() => import("./components/TrainDetail").then((m) => ({ default: m.TrainDetail })));

const TABS: { id: View; label: string }[] = [
  { id: "board", label: "Corridor board" }, { id: "detail", label: "Train detail" }, { id: "map", label: "Map" },
  { id: "sim", label: "Simulator" }, { id: "accuracy", label: "Accuracy" },
];

export default function App() {
  const { mode, setMode, theme, setTheme, view, setView, alerts, setAlertsOpen } = useUi();
  const trains = useTrains();
  const corridor = useCorridor();
  useAlertEngine(trains.data);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const fallback = trains.data?.some((t) => t.forecastSource === "NAIVE_FALLBACK");
  const open = alerts.filter((a) => !a.dismissed && !a.acknowledged).length;

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-panel focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b border-line bg-panel/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="mr-2">
            <h1 className="font-display text-2xl font-bold leading-none">Corridor ETA</h1>
            <p className="text-xs text-muted">{corridor.data?.name ?? "Live running forecast"}</p>
          </div>
          {mode === "controller" && (
            <nav aria-label="Views" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto px-1 md:order-none md:w-auto">
              {TABS.map((t) => (
                <button key={t.id} aria-current={view === t.id ? "page" : undefined} onClick={() => setView(t.id)}
                        className={cx("whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium", view === t.id ? "bg-accent/15 text-accent" : "text-muted hover:text-ink")}>{t.label}</button>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            <div role="group" aria-label="Display mode" className="inline-flex rounded border border-line p-0.5">
              {(["controller", "passenger"] as const).map((m) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}
                        className={cx("rounded px-2.5 py-1 text-sm capitalize", mode === m ? "bg-accent text-bg" : "text-muted hover:text-ink")}>{m}</button>
              ))}
            </div>
            <button className="btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
              {theme === "dark" ? "Light" : "Dark"}
            </button>
            <button className="btn" onClick={() => setAlertsOpen(true)} aria-label={`Alerts, ${open} unacknowledged`}>
              Alerts{open > 0 && <span className="num rounded bg-bad px-1.5 text-xs font-semibold text-bg">{open}</span>}
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-7xl space-y-4 px-4 py-5">
        {trains.error && <Banner tone="bad">Cannot reach the gateway ({(trains.error as Error).message}). Showing the last data received; retrying every few seconds.</Banner>}
        {fallback && <Banner tone="warn">The ML forecast service is unavailable. The gateway is serving naive propagation estimates until it recovers.</Banner>}
        <Suspense fallback={<div className="rounded border border-line bg-panel p-6 text-center text-muted" role="status">Loading view…</div>}>
          {mode === "passenger" ? <PassengerView /> : (
            <>
              {view === "board" && <CorridorBoard />}
              {view === "detail" && <TrainDetail />}
              {view === "map" && <CorridorMap />}
              {view === "sim" && <Simulator />}
              {view === "accuracy" && <AccuracyPanel />}
            </>
          )}
        </Suspense>
      </main>
      <AlertsHost />
    </div>
  );
}

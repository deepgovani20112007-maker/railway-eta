import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Mode, Theme, View } from "../types";

export type StatusFilter = "ALL" | "ON_TIME" | "MINOR_DELAY" | "SEVERE_DELAY" | "STALE";
export type SortKey = "trainId" | "stationSeq" | "delayMin" | "status" | "predictedFinalDelayMin";

export interface AlertRules { enabled: boolean; delayThreshold: number; headwayThreshold: number }
export interface AlertItem {
  id: string; key: string; trainId: string; kind: "delay" | "headway"; message: string;
  ts: number; acknowledged: boolean; dismissed: boolean; toasted: boolean;
}

interface UiState {
  mode: Mode; theme: Theme; view: View; selectedTrainId: string | null;
  search: string; statusFilter: StatusFilter; sort: { key: SortKey; dir: "asc" | "desc" };
  rules: AlertRules; alerts: AlertItem[]; alertsOpen: boolean; mutedTrains: Record<string, boolean>;
  setMode: (m: Mode) => void; setTheme: (t: Theme) => void; setView: (v: View) => void;
  select: (id: string | null, view?: View) => void;
  setSearch: (s: string) => void; setStatusFilter: (f: StatusFilter) => void; toggleSort: (k: SortKey) => void;
  setRules: (r: Partial<AlertRules>) => void; setTrainMuted: (id: string, muted: boolean) => void;
  pushAlert: (a: Omit<AlertItem, "id" | "ts" | "acknowledged" | "dismissed" | "toasted">) => void;
  markToasted: (id: string) => void; acknowledge: (id: string) => void; dismiss: (id: string) => void;
  clearAcknowledged: () => void; setAlertsOpen: (o: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      mode: "controller", theme: "dark", view: "board", selectedTrainId: null,
      search: "", statusFilter: "ALL", sort: { key: "delayMin", dir: "desc" },
      rules: { enabled: true, delayThreshold: 15, headwayThreshold: 5 }, alerts: [], alertsOpen: false, mutedTrains: {},
      setMode: (mode) => set({ mode }),
      setTheme: (theme) => set({ theme }),
      setView: (view) => set({ view }),
      select: (id, view) => set((s) => ({ selectedTrainId: id, view: view ?? s.view })),
      setSearch: (search) => set({ search }),
      setStatusFilter: (statusFilter) => set({ statusFilter }),
      toggleSort: (key) => set((s) => ({
        sort: s.sort.key === key ? { key, dir: s.sort.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" },
      })),
      setRules: (r) => set((s) => ({ rules: { ...s.rules, ...r } })),
      setTrainMuted: (id, muted) => set((s) => ({ mutedTrains: { ...s.mutedTrains, [id]: muted } })),
      pushAlert: (a) => set((s) => ({
        alerts: [{ ...a, id: `${a.key}:${Date.now()}`, ts: Date.now(), acknowledged: false, dismissed: false, toasted: false },
          ...s.alerts].slice(0, 100),
      })),
      markToasted: (id) => set((s) => ({ alerts: s.alerts.map((a) => (a.id === id ? { ...a, toasted: true } : a)) })),
      acknowledge: (id) => set((s) => ({ alerts: s.alerts.map((a) => (a.id === id ? { ...a, acknowledged: true, toasted: true } : a)) })),
      dismiss: (id) => set((s) => ({ alerts: s.alerts.map((a) => (a.id === id ? { ...a, dismissed: true, toasted: true } : a)) })),
      clearAcknowledged: () => set((s) => ({ alerts: s.alerts.filter((a) => !a.acknowledged && !a.dismissed) })),
      setAlertsOpen: (alertsOpen) => set({ alertsOpen }),
    }),
    { name: "eta-ui", partialize: (s) => ({ mode: s.mode, theme: s.theme, rules: s.rules }) },
  ),
);

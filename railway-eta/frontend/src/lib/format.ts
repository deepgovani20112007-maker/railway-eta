import type { Status } from "../types";

export const fmtTime = (iso: string | number | Date): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "–" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
};

export const addMin = (iso: string, min: number): number => Date.parse(iso) + min * 60_000;

export const fmtMin = (v: number, digits = 0): string => `${v.toFixed(digits)} min`;

export const fmtDelta = (v: number): string => {
  const r = Math.round(v * 10) / 10;
  return `${r > 0 ? "+" : ""}${r.toFixed(Math.abs(r) < 10 && r % 1 !== 0 ? 1 : 0)} min`;
};

export const STATUS_LABEL: Record<Status, string> = {
  ON_TIME: "On Time", MINOR_DELAY: "Minor Delay", SEVERE_DELAY: "Severe Delay", STALE: "Stale",
};
export const STATUS_CLASS: Record<Status, string> = {
  ON_TIME: "border-ok/50 bg-ok/10 text-ok",
  MINOR_DELAY: "border-warn/50 bg-warn/10 text-warn",
  SEVERE_DELAY: "border-bad/50 bg-bad/10 text-bad",
  STALE: "border-dashed border-muted/60 bg-muted/10 text-muted",
};
export const STATUS_COLOR_VAR: Record<Status, string> = {
  ON_TIME: "ok", MINOR_DELAY: "warn", SEVERE_DELAY: "bad", STALE: "muted",
};
export const WEATHER_LABEL = ["Clear", "Rain", "Fog", "Severe"] as const;

export const ageText = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "–";
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  const m = Math.floor(seconds / 60);
  return m < 60 ? `${m}m ${Math.floor(seconds % 60)}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
};

export const driverTone = (label: string): string => {
  const l = label.toLowerCase();
  if (l.includes("weather")) return "border-accent/50 bg-accent/10 text-accent";
  if (l.includes("congestion")) return "border-bad/50 bg-bad/10 text-bad";
  if (l.includes("dwell")) return "border-warn/50 bg-warn/10 text-warn";
  if (l.includes("recovery") || l.includes("schedule")) return "border-ok/50 bg-ok/10 text-ok";
  return "border-line bg-panel2 text-muted";
};

export const plainReason = (label: string): string => {
  const l = label.toLowerCase();
  if (l.includes("fog")) return "Fog is slowing trains on this stretch.";
  if (l.includes("rain")) return "Rain is slowing trains on this stretch.";
  if (l.includes("severe")) return "Severe weather is affecting services.";
  if (l.includes("congestion")) return "A train ahead is holding this one back.";
  if (l.includes("dwell")) return "Longer stops are adding time.";
  if (l.includes("peak")) return "Busy peak-hour traffic on the line.";
  if (l.includes("recovery")) return "The timetable has spare time to win minutes back.";
  if (l.includes("schedule")) return "Running to the timetable.";
  return "Earlier delay is carrying forward.";
};

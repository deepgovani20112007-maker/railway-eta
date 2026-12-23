import type {
  AccuracyRecord, Corridor, EtaResponse, TelemetryAck, TelemetryPayload, TrainSummary, WhatIfRequest, WhatIfResponse,
} from "../types";

const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.trim();
const ROOT = (RAW_BASE || "http://localhost:8080").replace(/\/+$/, "");
const BASE = `${ROOT}/api`;

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      let msg = `${res.status} ${res.statusText}`;
      try { const body = await res.json(); if (body?.message) msg = body.message; } catch { /* non-JSON body */ }
      throw new ApiError(msg, res.status);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e instanceof DOMException && e.name === "AbortError") throw new ApiError("Request timed out", 408);
    throw new ApiError("Backend unreachable", 0);
  } finally {
    clearTimeout(timer);
  }
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const api = {
  corridor: () => request<Corridor>("/corridor"),
  trains: () => request<TrainSummary[]>("/trains"),
  train: (id: string) => request<TrainSummary>(`/trains/${encodeURIComponent(id)}`),
  eta: (id: string) => request<EtaResponse>(`/trains/${encodeURIComponent(id)}/eta`),
  accuracy: (id: string) => request<AccuracyRecord[]>(`/trains/${encodeURIComponent(id)}/accuracy`),
  whatIf: (id: string, body: WhatIfRequest) =>
    request<WhatIfResponse>(`/trains/${encodeURIComponent(id)}/what-if`, post(body)),
  telemetry: (payload: TelemetryPayload) => request<TelemetryAck>("/trains/telemetry", post(payload)),
  mute: (id: string, muted: boolean) =>
    request<{ trainId: string; muted: boolean }>(`/demo/trains/${encodeURIComponent(id)}/mute?muted=${muted}`, { method: "POST" }),
  streamUrl: (id: string) => `${BASE}/trains/${encodeURIComponent(id)}/stream`,
};

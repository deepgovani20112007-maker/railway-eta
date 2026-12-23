import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { EtaResponse } from "../types";

export type StreamState = "idle" | "live" | "reconnecting" | "polling";

/** SSE subscription with exponential backoff; after 3 failed attempts we report "polling" while still retrying. */
export function useEtaStream(trainId: string | null): StreamState {
  const qc = useQueryClient();
  const [state, setState] = useState<StreamState>("idle");

  useEffect(() => {
    if (!trainId || typeof EventSource === "undefined") { setState(trainId ? "polling" : "idle"); return; }
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const source = new EventSource(api.streamUrl(trainId));
      es = source;
      source.onopen = () => {
        if (disposed || es !== source) return;
        attempt = 0;
        setState("live");
      };
      source.addEventListener("eta", (ev) => {
        if (disposed || es !== source) return;
        attempt = 0;
        setState("live");
        try {
          const parsed = JSON.parse((ev as MessageEvent<string>).data) as EtaResponse;
          if (parsed && typeof parsed.trainId === "string" && Array.isArray(parsed.stops)) {
            qc.setQueryData<EtaResponse>(["eta", trainId], (prev) =>
              !prev || parsed.lastEventId >= prev.lastEventId ? parsed : prev);
          }
        } catch {
          // Ignore malformed SSE payload rather than crashing the stream listener.
        }
      });
      source.onerror = () => {
        source.close();
        if (es === source) es = null;
        if (disposed) return;
        attempt += 1;
        setState(attempt >= 3 ? "polling" : "reconnecting");
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
      };
    };
    setState("reconnecting");
    connect();
    return () => { disposed = true; es?.close(); if (timer) clearTimeout(timer); };
  }, [trainId, qc]);

  return state;
}

export function useEta(trainId: string | null) {
  const stream = useEtaStream(trainId);
  const query = useQuery({
    queryKey: ["eta", trainId],
    queryFn: () => api.eta(trainId!),
    enabled: !!trainId,
    refetchInterval: stream === "live" ? false : 15_000,   // graceful fallback to 15s polling
    retry: 1,
  });
  return { ...query, stream };
}

/** Returns the station sequences whose predicted delay moved by >= threshold since the previous update. */
export function useEtaDiff(eta: EtaResponse | undefined, threshold = 2): Set<number> {
  const prev = useRef<{ train: string; id: number; map: Map<number, number> } | null>(null);
  const [flash, setFlash] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!eta) return;
    const map = new Map(eta.stops.map((s) => [s.stationSeq, s.predictedDelayMin]));
    const p = prev.current;
    if (p && p.train === eta.trainId && p.id !== eta.lastEventId) {
      const changed = new Set<number>();
      map.forEach((v, k) => { const o = p.map.get(k); if (o !== undefined && Math.abs(v - o) >= threshold) changed.add(k); });
      if (changed.size) setFlash(changed);
    }
    prev.current = { train: eta.trainId, id: eta.lastEventId, map };
  }, [eta, threshold]);

  useEffect(() => {
    if (flash.size === 0) return;
    const t = setTimeout(() => setFlash(new Set()), 2500);
    return () => clearTimeout(t);
  }, [flash]);

  return flash;
}

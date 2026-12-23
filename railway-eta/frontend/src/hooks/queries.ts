import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { TelemetryPayload, TrainSummary, WhatIfRequest } from "../types";

export const useCorridor = () => useQuery({ queryKey: ["corridor"], queryFn: api.corridor, staleTime: Infinity });

export const useTrains = () =>
  useQuery({ queryKey: ["trains"], queryFn: api.trains, refetchInterval: 5000, staleTime: 2000 });

export const useAccuracy = (trainId: string | null) =>
  useQuery({
    queryKey: ["accuracy", trainId], queryFn: () => api.accuracy(trainId!), enabled: !!trainId, refetchInterval: 20000,
  });

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function useWhatIf(trainId: string | null, scenario: WhatIfRequest, lastEventId: number | undefined) {
  const debounced = useDebounced(scenario, 300);
  return useQuery({
    queryKey: ["whatif", trainId, debounced, lastEventId],
    queryFn: () => api.whatIf(trainId!, debounced),
    enabled: !!trainId && lastEventId !== undefined,
    placeholderData: keepPreviousData,
  });
}

/** Sends telemetry with an optimistic patch of the board row; rolls back on failure. */
export function useSendTelemetry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: TelemetryPayload) => api.telemetry(p),
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ["trains"] });
      const previous = qc.getQueryData<TrainSummary[]>(["trains"]);
      qc.setQueryData<TrainSummary[]>(["trains"], (old) =>
        old?.map((t) => t.trainId !== p.trainId ? t : {
          ...t,
          delayMin: p.delayMin ?? t.delayMin,
          weatherSeverity: p.weatherSeverity ?? t.weatherSeverity,
          precedingTrainGapMin: p.precedingTrainGapMin ?? t.precedingTrainGapMin,
          secondsSinceLastPing: 0, stale: false,
        }));
      return { previous };
    },
    onError: (_e, _p, ctx) => { if (ctx?.previous) qc.setQueryData(["trains"], ctx.previous); },
    onSettled: (_d, _e, p) => {
      qc.invalidateQueries({ queryKey: ["trains"] });
      qc.invalidateQueries({ queryKey: ["eta", p.trainId] });
    },
  });
}

export function useMute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, muted }: { id: string; muted: boolean }) => api.mute(id, muted),
    onSettled: () => qc.invalidateQueries({ queryKey: ["trains"] }),
  });
}

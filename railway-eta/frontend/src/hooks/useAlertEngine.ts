import { useEffect, useRef } from "react";
import { useUi } from "../store/ui";
import type { TrainSummary } from "../types";

/** Raises an alert when a rule starts to hold; re-arms once the condition clears. */
export function useAlertEngine(trains: TrainSummary[] | undefined) {
  const rules = useUi((s) => s.rules);
  const pushAlert = useUi((s) => s.pushAlert);
  const active = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!trains || !rules.enabled) return;
    const now = new Set<string>();
    for (const t of trains) {
      if (t.predictedFinalDelayMin != null && t.predictedFinalDelayMin >= rules.delayThreshold) {
        const key = `${t.trainId}:delay`;
        now.add(key);
        if (!active.current.has(key)) {
          pushAlert({ key, trainId: t.trainId, kind: "delay",
            message: `${t.trainId} is forecast to reach the terminus ${Math.round(t.predictedFinalDelayMin)} min late` });
        }
      }
      if (!t.stale && t.precedingTrainGapMin < rules.headwayThreshold) {
        const key = `${t.trainId}:headway`;
        now.add(key);
        if (!active.current.has(key)) {
          pushAlert({ key, trainId: t.trainId, kind: "headway",
            message: `${t.trainId} is only ${t.precedingTrainGapMin.toFixed(1)} min behind the train ahead` });
        }
      }
    }
    active.current = now;
  }, [trains, rules, pushAlert]);
}

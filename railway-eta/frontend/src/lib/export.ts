import type { EtaResponse } from "../types";

function save(name: string, mime: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJson(eta: EtaResponse) {
  save(`eta_${eta.trainId}_${eta.lastEventId}.json`, "application/json", JSON.stringify(eta, null, 2));
}

export function exportCsv(eta: EtaResponse) {
  const head = ["train_id", "station_seq", "station_code", "scheduled_arrival", "eta", "predicted_delay_min",
    "p10_delay_min", "p90_delay_min", "delta_vs_prev_tick_min", "primary_delay_driver", "source"];
  const rows = eta.stops.map((s) => [eta.trainId, s.stationSeq, s.stationCode, s.scheduledArrival, s.etaIso,
    s.predictedDelayMin, s.p10DelayMin, s.p90DelayMin, s.deltaVsPrevTickMin, `"${s.primaryDelayDriver}"`, eta.source]);
  save(`eta_${eta.trainId}_${eta.lastEventId}.csv`, "text/csv", [head, ...rows].map((r) => r.join(",")).join("\n"));
}

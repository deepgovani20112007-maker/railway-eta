export type Status = "ON_TIME" | "MINOR_DELAY" | "SEVERE_DELAY" | "STALE";
export type ForecastSource = "LIGHTGBM" | "NAIVE_FALLBACK";

export interface Station {
  seq: number; code: string; name: string; lat: number; lon: number;
  kmFromPrev: number; cumKm: number; schedRunMin: number; schedDwellMin: number;
}
export interface Corridor { corridorId: string; name: string; stations: Station[] }

export interface TrainSummary {
  trainId: string; corridorId: string; stationSeq: number; stationCode: string; stationName: string;
  nextStationName: string | null; delayMin: number; status: Status; stale: boolean;
  lastReceivedAt: string; secondsSinceLastPing: number; recentDelays: number[];
  lat: number | null; lon: number | null; segmentFraction: number; atStation: boolean;
  precedingTrainGapMin: number; weatherSeverity: number;
  predictedFinalDelayMin: number | null; forecastSource: ForecastSource | null;
}

export interface CompletedStop {
  stationSeq: number; stationCode: string; stationName: string;
  scheduledArrival: string; actualArrival: string; delayMin: number;
}

export interface StopForecast {
  stationSeq: number; stationCode: string; stationName: string; scheduledArrival: string; etaIso: string;
  predictedDelayMin: number; p10DelayMin: number; p90DelayMin: number; deltaVsPrevTickMin: number;
  primaryDelayDriver: string; contributions: Record<string, number>;
}

export interface EtaResponse {
  trainId: string; lastEventId: number; generatedAt: string; source: ForecastSource;
  fallbackReason: string | null; modelVersion: string | null; currentStationSeq: number;
  currentDelayMin: number; weatherSeverity: number; precedingTrainGapMin: number;
  stops: StopForecast[]; completedStops: CompletedStop[];
}

export interface AccuracyRecord {
  stationSeq: number; stationCode: string; at: string;
  forecastDelayMin: number; actualDelayMin: number; errorMin: number;
}

export interface TelemetryPayload {
  trainId: string; eventType: "STATION_ARRIVAL" | "GPS_PING"; stationSeq: number;
  eventTime?: string; lat?: number; lon?: number; delayMin?: number;
  weatherSeverity?: number; precedingTrainGapMin?: number;
}
export interface TelemetryAck {
  trainId: string; lastEventId: number; stationSeq: number; delayMin: number; status: string;
}
export interface WhatIfRequest { weatherSeverity?: number; precedingTrainGapMin?: number; holdMin?: number }
export interface WhatIfResponse { baseline: EtaResponse; scenario: EtaResponse }

export type Mode = "controller" | "passenger";
export type Theme = "dark" | "light";
export type View = "board" | "detail" | "map" | "sim" | "accuracy";

package com.railway.eta.model;

import java.time.Instant;
import java.util.List;

/** Latest known state of a train. lastEventId increases with every accepted telemetry event. */
public record TrainState(String trainId, String corridorId, int stationSeq, boolean atStation, double delayMin,
                         int weatherSeverity, double precedingTrainGapMin, Double lat, Double lon,
                         Instant lastEventTime, Instant lastReceivedAt, long lastEventId,
                         List<Double> recentDelays, List<CompletedStop> completed) {}

package com.railway.eta.model;

import java.time.Instant;
import java.util.List;

public record TrainSummary(String trainId, String corridorId, int stationSeq, String stationCode, String stationName,
                           String nextStationName, double delayMin, String status, boolean stale,
                           Instant lastReceivedAt, long secondsSinceLastPing, List<Double> recentDelays,
                           Double lat, Double lon, double segmentFraction, boolean atStation,
                           double precedingTrainGapMin, int weatherSeverity,
                           Double predictedFinalDelayMin, String forecastSource) {}

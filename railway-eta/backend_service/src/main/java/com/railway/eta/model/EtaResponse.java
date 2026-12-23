package com.railway.eta.model;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;

public record EtaResponse(String trainId, long lastEventId, Instant generatedAt,
                          @Schema(description = "LIGHTGBM or NAIVE_FALLBACK") String source,
                          String fallbackReason, String modelVersion, int currentStationSeq, double currentDelayMin,
                          int weatherSeverity, double precedingTrainGapMin,
                          List<StopForecast> stops, List<CompletedStop> completedStops) {}

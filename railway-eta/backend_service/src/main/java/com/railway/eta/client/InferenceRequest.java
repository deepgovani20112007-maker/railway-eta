package com.railway.eta.client;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;

public record InferenceRequest(
        @JsonProperty("train_id") String trainId,
        @JsonProperty("current_station_seq") int currentStationSeq,
        @JsonProperty("current_delay_min") double currentDelayMin,
        @JsonProperty("weather_severity") int weatherSeverity,
        @JsonProperty("preceding_train_gap_min") double precedingTrainGapMin,
        @JsonProperty("current_station_scheduled_dwell_min") double currentStationScheduledDwellMin,
        @JsonProperty("remaining_stops") List<Stop> remainingStops) {

    public record Stop(
            @JsonProperty("station_code") String stationCode,
            @JsonProperty("station_seq") int stationSeq,
            @JsonProperty("scheduled_arrival_iso") Instant scheduledArrivalIso,
            @JsonProperty("scheduled_segment_min") double scheduledSegmentMin,
            @JsonProperty("segment_km") double segmentKm,
            @JsonProperty("scheduled_dwell_min") double scheduledDwellMin) {}
}

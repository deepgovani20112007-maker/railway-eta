package com.railway.eta.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@JsonIgnoreProperties(ignoreUnknown = true)
public record InferenceResponse(
        @JsonProperty("train_id") String trainId,
        @JsonProperty("model_version") String modelVersion,
        List<Stop> stops) {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Stop(
            @JsonProperty("station_code") String stationCode,
            @JsonProperty("station_seq") int stationSeq,
            @JsonProperty("scheduled_arrival_iso") Instant scheduledArrivalIso,
            @JsonProperty("eta_iso") Instant etaIso,
            @JsonProperty("predicted_delay_min") double predictedDelayMin,
            @JsonProperty("p10_delay_min") double p10DelayMin,
            @JsonProperty("p90_delay_min") double p90DelayMin,
            @JsonProperty("delta_delay_min") double deltaDelayMin,
            @JsonProperty("primary_delay_driver") String primaryDelayDriver,
            Map<String, Double> contributions) {}
}

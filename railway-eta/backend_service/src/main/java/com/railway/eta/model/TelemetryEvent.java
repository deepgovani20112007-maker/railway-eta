package com.railway.eta.model;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

@Schema(description = "Simulated GPS ping or station arrival event for a train")
public record TelemetryEvent(
        @NotBlank @Size(max = 32) @Pattern(regexp = "^[A-Za-z0-9_-]+$") String trainId,
        @NotNull EventType eventType,
        @NotNull @Min(0) Integer stationSeq,
        @Schema(description = "Event time; defaults to server time") Instant eventTime,
        @DecimalMin("-90") @DecimalMax("90") Double lat,
        @DecimalMin("-180") @DecimalMax("180") Double lon,
        @Schema(description = "Current delay in minutes. For STATION_ARRIVAL it is derived from the timetable when omitted")
        @DecimalMin("-30") @DecimalMax("720") Double delayMin,
        @Min(0) @Max(3) Integer weatherSeverity,
        @DecimalMin("0") @DecimalMax("240") Double precedingTrainGapMin) {
}

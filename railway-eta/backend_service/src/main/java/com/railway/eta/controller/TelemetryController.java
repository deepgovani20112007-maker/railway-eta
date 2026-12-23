package com.railway.eta.controller;

import com.railway.eta.model.TelemetryAck;
import com.railway.eta.model.TelemetryEvent;
import com.railway.eta.model.TrainState;
import com.railway.eta.service.TelemetryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/trains")
@Tag(name = "Telemetry")
public class TelemetryController {
    private final TelemetryService telemetry;

    public TelemetryController(TelemetryService telemetry) { this.telemetry = telemetry; }

    @PostMapping("/telemetry")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Ingest a GPS ping or station arrival and update the latest train state")
    @ApiResponse(responseCode = "202", description = "Event accepted")
    @ApiResponse(responseCode = "404", description = "Unknown train")
    public TelemetryAck ingest(@Valid @RequestBody TelemetryEvent event) {
        TrainState s = telemetry.ingest(event);
        return new TelemetryAck(s.trainId(), s.lastEventId(), s.stationSeq(), s.delayMin(), "ACCEPTED");
    }
}

package com.railway.eta.controller;

import com.railway.eta.model.AccuracyRecord;
import com.railway.eta.model.EtaResponse;
import com.railway.eta.model.TrainSummary;
import com.railway.eta.model.WhatIfRequest;
import com.railway.eta.model.WhatIfResponse;
import com.railway.eta.service.EtaService;
import com.railway.eta.service.StreamService;
import com.railway.eta.service.SummaryService;
import com.railway.eta.store.TrainStateStore;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/trains")
@Tag(name = "Trains & ETA")
public class TrainController {
    private final SummaryService summaries;
    private final EtaService eta;
    private final StreamService stream;
    private final TrainStateStore store;

    public TrainController(SummaryService summaries, EtaService eta, StreamService stream, TrainStateStore store) {
        this.summaries = summaries;
        this.eta = eta;
        this.stream = stream;
        this.store = store;
    }

    @GetMapping
    @Operation(summary = "List all active trains with status, trend and predicted final delay")
    public List<TrainSummary> list() { return summaries.list(); }

    @GetMapping("/{trainId}")
    @Operation(summary = "Summary of one train")
    @ApiResponse(responseCode = "404", description = "Unknown train")
    public TrainSummary get(@PathVariable String trainId) { return summaries.get(trainId); }

    @GetMapping("/{trainId}/eta")
    @Operation(summary = "Live ETA forecast (LightGBM, naive fallback if the ML service times out); cached by trainId + lastEventId")
    @ApiResponse(responseCode = "404", description = "Unknown train or no telemetry yet")
    public EtaResponse eta(@PathVariable String trainId) { return eta.getEta(trainId); }

    @PostMapping("/{trainId}/what-if")
    @Operation(summary = "Compare the baseline forecast with a what-if scenario (weather, headway gap, hold)")
    public WhatIfResponse whatIf(@PathVariable String trainId, @Valid @RequestBody WhatIfRequest request) {
        return eta.whatIf(trainId, request);
    }

    @GetMapping("/{trainId}/accuracy")
    @Operation(summary = "Forecast vs actual delay at completed stops")
    public List<AccuracyRecord> accuracy(@PathVariable String trainId) {
        summaries.get(trainId); // 404 for unknown trains
        return store.accuracy(trainId);
    }

    @GetMapping(value = "/{trainId}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Server-Sent Events stream of ETA updates (event name: eta)")
    public SseEmitter stream(@PathVariable String trainId) { return stream.subscribe(trainId); }
}

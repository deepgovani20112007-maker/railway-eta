package com.railway.eta.controller;

import com.railway.eta.exception.TrainNotFoundException;
import com.railway.eta.model.CorridorInfo;
import com.railway.eta.service.CorridorService;
import com.railway.eta.service.DemoControl;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@Tag(name = "Corridor")
public class CorridorController {
    private final CorridorService corridor;
    private final DemoControl demo;

    public CorridorController(CorridorService corridor, DemoControl demo) {
        this.corridor = corridor;
        this.demo = demo;
    }

    @GetMapping("/corridor")
    @Operation(summary = "Corridor definition: stations, coordinates, distances and scheduled running times")
    public CorridorInfo corridor() { return corridor.info(); }

    @PostMapping("/demo/trains/{trainId}/mute")
    @Operation(summary = "Demo only: silence or resume a simulated telemetry feed to trigger the Stale state")
    public Map<String, Object> mute(@PathVariable String trainId, @RequestParam boolean muted) {
        if (corridor.schedule(trainId).isEmpty()) throw new TrainNotFoundException(trainId);
        demo.setMuted(trainId, muted);
        return Map.of("trainId", trainId, "muted", muted);
    }
}

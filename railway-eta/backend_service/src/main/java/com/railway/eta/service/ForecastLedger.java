package com.railway.eta.service;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Remembers the latest baseline forecast (predicted delay per station) of each train. */
@Component
public class ForecastLedger {
    private final Map<String, Map<Integer, Double>> latest = new ConcurrentHashMap<>();

    public Map<Integer, Double> latest(String trainId) { return latest.getOrDefault(trainId, Map.of()); }

    public Optional<Double> forecastFor(String trainId, int seq) { return Optional.ofNullable(latest(trainId).get(seq)); }

    public void record(String trainId, Map<Integer, Double> forecast) { latest.put(trainId, Map.copyOf(forecast)); }
}

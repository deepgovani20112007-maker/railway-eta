package com.railway.eta.model;

import java.time.Instant;
import java.util.Map;

public record StopForecast(int stationSeq, String stationCode, String stationName, Instant scheduledArrival,
                           Instant etaIso, double predictedDelayMin, double p10DelayMin, double p90DelayMin,
                           double deltaVsPrevTickMin, String primaryDelayDriver, Map<String, Double> contributions) {}

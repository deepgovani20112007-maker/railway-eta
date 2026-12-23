package com.railway.eta.model;

import java.time.Instant;

public record AccuracyRecord(int stationSeq, String stationCode, Instant at,
                             double forecastDelayMin, double actualDelayMin, double errorMin) {}

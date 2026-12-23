package com.railway.eta.model;

import java.time.Instant;

public record CompletedStop(int stationSeq, String stationCode, String stationName,
                            Instant scheduledArrival, Instant actualArrival, double delayMin) {}

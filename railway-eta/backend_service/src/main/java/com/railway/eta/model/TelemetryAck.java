package com.railway.eta.model;

public record TelemetryAck(String trainId, long lastEventId, int stationSeq, double delayMin, String status) {}

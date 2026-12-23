package com.railway.eta.exception;

public class TrainNotFoundException extends RuntimeException {
    public TrainNotFoundException(String trainId) {
        super("Train not found or no telemetry received yet: " + trainId);
    }
}

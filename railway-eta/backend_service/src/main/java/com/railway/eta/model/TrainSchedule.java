package com.railway.eta.model;

import java.time.Instant;

public record TrainSchedule(String trainId, Instant originDeparture) {}

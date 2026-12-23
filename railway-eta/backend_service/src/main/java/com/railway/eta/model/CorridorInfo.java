package com.railway.eta.model;

import java.util.List;

public record CorridorInfo(String corridorId, String name, List<Station> stations) {}

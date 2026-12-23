package com.railway.eta.model;

public record Station(int seq, String code, String name, double lat, double lon,
                      double kmFromPrev, double cumKm, double schedRunMin, double schedDwellMin) {}

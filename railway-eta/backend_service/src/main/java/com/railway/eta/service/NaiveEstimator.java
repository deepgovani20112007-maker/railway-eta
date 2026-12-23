package com.railway.eta.service;

import com.railway.eta.model.StopForecast;
import com.railway.eta.model.Station;
import com.railway.eta.model.TrainSchedule;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/** Fallback when the ML service is unavailable: carry the delay forward with a small buffer recovery and weather drift. */
@Component
public class NaiveEstimator {
    private static final double RECOVERY_PER_STOP = 0.3;
    private static final double WEATHER_PENALTY = 0.5;

    private final CorridorService corridor;

    public NaiveEstimator(CorridorService corridor) { this.corridor = corridor; }

    public List<StopForecast> estimate(TrainSchedule schedule, List<Station> remaining, double currentDelay,
                                       int weather, Map<Integer, Double> previous) {
        List<StopForecast> out = new ArrayList<>();
        double delay = Math.max(0, currentDelay);
        int step = 0;
        for (Station st : remaining) {
            step++;
            double weatherDrift = WEATHER_PENALTY * weather;
            double delta = weatherDrift - RECOVERY_PER_STOP;
            delay = Math.max(0, delay + delta);
            double band = 1.0 + 0.8 * step;
            Instant sched = corridor.scheduledArrival(schedule, st.seq());
            Map<String, Double> contrib = new LinkedHashMap<>();
            contrib.put("Weather", round(weatherDrift));
            contrib.put("Baseline Drift", -RECOVERY_PER_STOP);
            String driver = delta > 0.3 ? "Carry-over Delay (naive)" : delta < -0.3 ? "Timetable Buffer Recovery" : "Running to Schedule";
            out.add(new StopForecast(st.seq(), st.code(), st.name(), sched,
                    sched.plusMillis(Math.round(delay * 60_000)), round(delay), round(Math.max(0, delay - band)),
                    round(delay + band * 1.5), round(delay - previous.getOrDefault(st.seq(), delay)), driver, contrib));
        }
        return out;
    }

    private static double round(double v) { return Math.round(v * 100.0) / 100.0; }
}

package com.railway.eta.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.railway.eta.model.CorridorInfo;
import com.railway.eta.model.Station;
import com.railway.eta.model.TrainSchedule;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

/** Static corridor definition (from shared/corridor.json) plus per-train timetables. */
@Service
public class CorridorService {
    private final CorridorInfo info;
    private final Map<String, TrainSchedule> schedules = new ConcurrentHashMap<>();

    public CorridorService(ObjectMapper mapper) throws IOException {
        try (InputStream in = new ClassPathResource("corridor.json").getInputStream()) {
            JsonNode root = mapper.readTree(in);
            List<Station> stations = new ArrayList<>();
            double cum = 0;
            for (JsonNode n : root.get("stations")) {
                cum += n.get("km_from_prev").asDouble();
                stations.add(new Station(n.get("seq").asInt(), n.get("code").asText(), n.get("name").asText(),
                        n.get("lat").asDouble(), n.get("lon").asDouble(), n.get("km_from_prev").asDouble(), cum,
                        n.get("sched_run_min").asDouble(), n.get("sched_dwell_min").asDouble()));
            }
            this.info = new CorridorInfo(root.get("corridor_id").asText(), root.get("name").asText(), List.copyOf(stations));
        }
    }

    public CorridorInfo info() { return info; }

    public Station station(int seq) { return info.stations().get(seq); }

    public int lastSeq() { return info.stations().size() - 1; }

    public void register(String trainId, Instant originDeparture) {
        schedules.put(trainId, new TrainSchedule(trainId, originDeparture));
    }

    public Optional<TrainSchedule> schedule(String trainId) { return Optional.ofNullable(schedules.get(trainId)); }

    public Instant scheduledArrival(TrainSchedule s, int seq) {
        double minutes = 0;
        for (int i = 1; i <= seq; i++) {
            minutes += station(i).schedRunMin();
            if (i < seq) minutes += station(i).schedDwellMin();
        }
        return s.originDeparture().plusMillis(Math.round(minutes * 60_000));
    }

    public Instant scheduledDeparture(TrainSchedule s, int seq) {
        if (seq == 0) return s.originDeparture();
        return scheduledArrival(s, seq).plusMillis(Math.round(station(seq).schedDwellMin() * 60_000));
    }
}

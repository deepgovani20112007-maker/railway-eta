package com.railway.eta.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.railway.eta.client.InferenceClient;
import com.railway.eta.client.InferenceRequest;
import com.railway.eta.client.InferenceResponse;
import com.railway.eta.client.InferenceUnavailableException;
import com.railway.eta.config.AppProperties;
import com.railway.eta.exception.TrainNotFoundException;
import com.railway.eta.model.EtaResponse;
import com.railway.eta.model.Station;
import com.railway.eta.model.StopForecast;
import com.railway.eta.model.TrainSchedule;
import com.railway.eta.model.TrainState;
import com.railway.eta.model.WhatIfRequest;
import com.railway.eta.model.WhatIfResponse;
import com.railway.eta.store.TrainStateStore;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class EtaService {
    private static final Logger log = LoggerFactory.getLogger(EtaService.class);

    private final TrainStateStore store;
    private final CorridorService corridor;
    private final InferenceClient client;
    private final NaiveEstimator naive;
    private final ForecastLedger ledger;
    private final Clock clock;
    private final Cache<String, EtaResponse> cache;

    public EtaService(TrainStateStore store, CorridorService corridor, InferenceClient client, NaiveEstimator naive,
                      ForecastLedger ledger, Clock clock, AppProperties props) {
        this.store = store;
        this.corridor = corridor;
        this.client = client;
        this.naive = naive;
        this.ledger = ledger;
        this.clock = clock;
        this.cache = Caffeine.newBuilder().maximumSize(props.cache().maxSize()).expireAfterWrite(props.cache().ttl()).build();
    }

    private static final Duration FALLBACK_RETRY_AFTER = Duration.ofSeconds(15);

    /** Baseline ETA, cached by trainId + lastEventId (re-checks ML quickly when serving a fallback). */
    public EtaResponse getEta(String trainId) {
        TrainState state = store.find(trainId).orElseThrow(() -> new TrainNotFoundException(trainId));
        String key = trainId + ":" + state.lastEventId();
        EtaResponse cached = cache.getIfPresent(key);
        if (cached != null) {
            boolean staleFallback = "NAIVE_FALLBACK".equals(cached.source())
                    && Duration.between(cached.generatedAt(), clock.instant()).compareTo(FALLBACK_RETRY_AFTER) >= 0;
            if (!staleFallback) {
                return cached;
            }
            EtaResponse refreshed = compute(state, null);
            cache.put(key, refreshed);
            return refreshed;
        }
        return cache.get(key, k -> compute(state, null));
    }

    /** What-if: baseline vs scenario overrides (never cached, never recorded in the ledger). */
    public WhatIfResponse whatIf(String trainId, WhatIfRequest scenario) {
        EtaResponse baseline = getEta(trainId);
        TrainState state = store.find(trainId).orElseThrow(() -> new TrainNotFoundException(trainId));
        return new WhatIfResponse(baseline, compute(state, scenario));
    }

    private EtaResponse compute(TrainState s, WhatIfRequest sc) {
        TrainSchedule schedule = corridor.schedule(s.trainId()).orElseThrow(() -> new TrainNotFoundException(s.trainId()));
        double delay = s.delayMin() + (sc != null && sc.holdMin() != null ? sc.holdMin() : 0.0);
        int weather = sc != null && sc.weatherSeverity() != null ? sc.weatherSeverity() : s.weatherSeverity();
        double gap = sc != null && sc.precedingTrainGapMin() != null ? sc.precedingTrainGapMin() : s.precedingTrainGapMin();

        List<Station> remaining = new ArrayList<>();
        for (int i = s.stationSeq() + 1; i <= corridor.lastSeq(); i++) remaining.add(corridor.station(i));
        Map<Integer, Double> previous = ledger.latest(s.trainId());

        String source = "LIGHTGBM";
        String reason = null;
        String modelVersion = null;
        List<StopForecast> stops;

        if (remaining.isEmpty()) {
            stops = List.of();
        } else {
            try {
                List<InferenceRequest.Stop> reqStops = remaining.stream().map(st -> new InferenceRequest.Stop(
                        st.code(), st.seq(), corridor.scheduledArrival(schedule, st.seq()),
                        st.schedRunMin(), st.kmFromPrev(), st.schedDwellMin())).toList();
                InferenceResponse resp = client.predict(new InferenceRequest(
                        s.trainId(), s.stationSeq(), delay, weather, gap,
                        corridor.station(s.stationSeq()).schedDwellMin(), reqStops));
                modelVersion = resp.modelVersion();
                stops = new ArrayList<>();
                for (InferenceResponse.Stop p : resp.stops()) {
                    Station st = corridor.station(p.stationSeq());
                    stops.add(new StopForecast(p.stationSeq(), p.stationCode(), st.name(), p.scheduledArrivalIso(),
                            p.etaIso(), p.predictedDelayMin(), p.p10DelayMin(), p.p90DelayMin(),
                            Math.round((p.predictedDelayMin() - previous.getOrDefault(p.stationSeq(), p.predictedDelayMin())) * 100.0) / 100.0,
                            p.primaryDelayDriver(), p.contributions() == null ? Map.of() : p.contributions()));
                }
            } catch (InferenceUnavailableException ex) {
                log.warn("falling back to naive propagation for train={} reason={}", s.trainId(), ex.getMessage());
                source = "NAIVE_FALLBACK";
                reason = ex.getMessage();
                stops = naive.estimate(schedule, remaining, delay, weather, previous);
            }
        }

        if (sc == null) {
            Map<Integer, Double> snapshot = new LinkedHashMap<>();
            for (StopForecast f : stops) snapshot.put(f.stationSeq(), f.predictedDelayMin());
            ledger.record(s.trainId(), snapshot);
        }
        return new EtaResponse(s.trainId(), s.lastEventId(), clock.instant(), source, reason, modelVersion,
                s.stationSeq(), delay, weather, gap, stops, s.completed());
    }
}

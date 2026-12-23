package com.railway.eta.service;

import com.railway.eta.config.AppProperties;
import com.railway.eta.exception.TrainNotFoundException;
import com.railway.eta.model.EtaResponse;
import com.railway.eta.model.Station;
import com.railway.eta.model.TrainState;
import com.railway.eta.model.TrainSummary;
import com.railway.eta.store.TrainStateStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class SummaryService {
    private static final Logger log = LoggerFactory.getLogger(SummaryService.class);
    private final TrainStateStore store;
    private final CorridorService corridor;
    private final EtaService eta;
    private final AppProperties props;
    private final Clock clock;

    public SummaryService(TrainStateStore store, CorridorService corridor, EtaService eta, AppProperties props, Clock clock) {
        this.store = store;
        this.corridor = corridor;
        this.eta = eta;
        this.props = props;
        this.clock = clock;
    }

    public List<TrainSummary> list() {
        return store.findAll().stream().sorted(Comparator.comparing(TrainState::trainId)).map(this::summarize).toList();
    }

    public TrainSummary get(String trainId) {
        return summarize(store.find(trainId).orElseThrow(() -> new TrainNotFoundException(trainId)));
    }

    private TrainSummary summarize(TrainState s) {
        Instant now = clock.instant();
        long age = Math.max(0, Duration.between(s.lastReceivedAt(), now).getSeconds());
        boolean stale = age > props.stale().thresholdSeconds();
        String status = stale ? "STALE" : s.delayMin() <= 2 ? "ON_TIME" : s.delayMin() <= 10 ? "MINOR_DELAY" : "SEVERE_DELAY";
        Station cur = corridor.station(s.stationSeq());
        Station next = s.stationSeq() < corridor.lastSeq() ? corridor.station(s.stationSeq() + 1) : null;

        Double finalDelay = null;
        String source = null;
        try {
            EtaResponse r = eta.getEta(s.trainId());
            source = r.source();
            finalDelay = r.stops().isEmpty() ? s.delayMin() : r.stops().get(r.stops().size() - 1).predictedDelayMin();
        } catch (RuntimeException ex) {
            log.warn("could not compute forecast for summary train={}: {}", s.trainId(), ex.getMessage());
        }
        return new TrainSummary(s.trainId(), s.corridorId(), s.stationSeq(), cur.code(), cur.name(),
                next == null ? null : next.name(), s.delayMin(), status, stale, s.lastReceivedAt(), age,
                s.recentDelays(), s.lat(), s.lon(), fraction(s, cur, next), s.atStation(),
                s.precedingTrainGapMin(), s.weatherSeverity(), finalDelay, source);
    }

    /** Projects the last GPS fix onto the current segment (0..1). */
    private static double fraction(TrainState s, Station a, Station b) {
        if (b == null || s.atStation() || s.lat() == null || s.lon() == null) return 0.0;
        double k = Math.cos(Math.toRadians(a.lat()));
        double abx = (b.lon() - a.lon()) * k, aby = b.lat() - a.lat();
        double apx = (s.lon() - a.lon()) * k, apy = s.lat() - a.lat();
        double len2 = abx * abx + aby * aby;
        if (len2 == 0) return 0.0;
        return Math.max(0.0, Math.min(1.0, (apx * abx + apy * aby) / len2));
    }
}

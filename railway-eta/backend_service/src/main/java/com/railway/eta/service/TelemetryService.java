package com.railway.eta.service;

import com.railway.eta.exception.TrainNotFoundException;
import com.railway.eta.model.AccuracyRecord;
import com.railway.eta.model.CompletedStop;
import com.railway.eta.model.EventType;
import com.railway.eta.model.Station;
import com.railway.eta.model.TelemetryEvent;
import com.railway.eta.model.TrainSchedule;
import com.railway.eta.model.TrainState;
import com.railway.eta.store.TrainStateStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class TelemetryService {
    private static final Logger log = LoggerFactory.getLogger(TelemetryService.class);
    private static final double DEFAULT_GAP_MIN = 30.0;

    private final TrainStateStore store;
    private final CorridorService corridor;
    private final ForecastLedger ledger;
    private final StreamService stream;
    private final Clock clock;

    public TelemetryService(TrainStateStore store, CorridorService corridor, ForecastLedger ledger,
                            StreamService stream, Clock clock) {
        this.store = store;
        this.corridor = corridor;
        this.ledger = ledger;
        this.stream = stream;
        this.clock = clock;
    }

    public TrainState ingest(TelemetryEvent e) {
        TrainSchedule schedule = corridor.schedule(e.trainId()).orElseThrow(() -> new TrainNotFoundException(e.trainId()));
        if (e.stationSeq() > corridor.lastSeq()) {
            throw new IllegalArgumentException("stationSeq must be between 0 and " + corridor.lastSeq());
        }
        Instant now = clock.instant();
        Instant eventTime = e.eventTime() != null ? e.eventTime() : now;
        TrainState prev = store.find(e.trainId()).orElse(null);
        if (prev != null && eventTime.isBefore(prev.lastEventTime())) {
            log.warn("ignoring out-of-order event train={} eventTime={} last={}", e.trainId(), eventTime, prev.lastEventTime());
            return prev;
        }

        boolean arrival = e.eventType() == EventType.STATION_ARRIVAL;
        int seq = e.stationSeq();
        Station station = corridor.station(seq);
        Instant scheduled = corridor.scheduledArrival(schedule, seq);

        double delay;
        if (e.delayMin() != null) delay = e.delayMin();
        else if (arrival) delay = Duration.between(scheduled, eventTime).toMillis() / 60_000.0;
        else delay = prev != null ? prev.delayMin() : 0.0;
        delay = Math.round(delay * 100.0) / 100.0;

        int weather = e.weatherSeverity() != null ? e.weatherSeverity() : prev != null ? prev.weatherSeverity() : 0;
        double gap = e.precedingTrainGapMin() != null ? e.precedingTrainGapMin()
                : prev != null ? prev.precedingTrainGapMin() : DEFAULT_GAP_MIN;
        Double lat = e.lat() != null ? e.lat() : arrival || prev == null ? station.lat() : prev.lat();
        Double lon = e.lon() != null ? e.lon() : arrival || prev == null ? station.lon() : prev.lon();

        List<CompletedStop> completed = prev == null ? new ArrayList<>() : new ArrayList<>(prev.completed());
        List<Double> recent = prev == null ? new ArrayList<>() : new ArrayList<>(prev.recentDelays());
        boolean newArrival = arrival && (prev == null || !prev.atStation() || prev.stationSeq() != seq);

        if (arrival && seq == 0) { completed.clear(); recent.clear(); }
        if (arrival) {
            final int s = seq;
            completed.removeIf(c -> c.stationSeq() == s);
            completed.add(new CompletedStop(seq, station.code(), station.name(), scheduled, eventTime, delay));
            completed.sort(Comparator.comparingInt(CompletedStop::stationSeq));
            if (newArrival) {
                recent.add(delay);
                while (recent.size() > 5) recent.remove(0);
            }
        }
        if (newArrival && seq > 0) {
            final double actual = delay;
            ledger.forecastFor(e.trainId(), seq).ifPresent(f -> store.appendAccuracy(e.trainId(),
                    new AccuracyRecord(seq, station.code(), eventTime, f, actual, Math.round((actual - f) * 100.0) / 100.0)));
        }

        long eventId = prev == null ? 1 : prev.lastEventId() + 1;
        TrainState next = new TrainState(e.trainId(), corridor.info().corridorId(), seq, arrival, delay, weather, gap,
                lat, lon, eventTime, now, eventId, recent, completed);
        store.save(next);
        stream.onTrainUpdated(e.trainId());
        log.info("telemetry train={} type={} seq={} delay={} eventId={}", e.trainId(), e.eventType(), seq, delay, eventId);
        return next;
    }
}

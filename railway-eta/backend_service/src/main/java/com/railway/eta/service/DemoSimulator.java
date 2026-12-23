package com.railway.eta.service;

import com.railway.eta.config.AppProperties;
import com.railway.eta.model.EventType;
import com.railway.eta.model.Station;
import com.railway.eta.model.TelemetryEvent;
import com.railway.eta.model.TrainSchedule;
import com.railway.eta.model.TrainState;
import com.railway.eta.store.TrainStateStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Seeds a roster of trains on the corridor and keeps them moving in real time so the dashboard is alive without
 * external feeds. Injected holds / weather changes (via POST /api/trains/telemetry) are adopted and propagate.
 */
@Component
@ConditionalOnProperty(name = "eta.demo.enabled", havingValue = "true", matchIfMissing = true)
public class DemoSimulator implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DemoSimulator.class);

    private static final class Sim {
        int seq;
        Instant departTime;
        Instant expectedArrival;
        Instant finishedAt;
        double lastSentDelay;
    }

    private final Map<String, Sim> sims = new ConcurrentHashMap<>();
    private final AppProperties props;
    private final CorridorService corridor;
    private final TelemetryService telemetry;
    private final EtaService eta;
    private final TrainStateStore store;
    private final DemoControl control;
    private final Clock clock;

    public DemoSimulator(AppProperties props, CorridorService corridor, TelemetryService telemetry, EtaService eta,
                         TrainStateStore store, DemoControl control, Clock clock) {
        this.props = props;
        this.corridor = corridor;
        this.telemetry = telemetry;
        this.eta = eta;
        this.store = store;
        this.control = control;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        Instant now = clock.instant();
        for (int i = 0; i < props.demo().trainCount(); i++) {
            String id = "WR" + (101 + i);
            seedTrain(id, now.minus(Duration.ofMinutes(40L * i + 10)), now, i % 4 == 3 ? 2 : 0);
        }
        log.info("demo simulator seeded {} trains", sims.size());
    }

    private void seedTrain(String id, Instant origin, Instant now, int weather) {
        ThreadLocalRandom rnd = ThreadLocalRandom.current();
        corridor.register(id, origin);
        TrainSchedule sch = corridor.schedule(id).orElseThrow();
        int k = 0;
        for (int i = 0; i <= corridor.lastSeq(); i++) {
            if (!corridor.scheduledDeparture(sch, i).isAfter(now)) k = i;
        }
        double delay = rnd.nextDouble(0, 2);
        for (int seq = 0; seq <= k; seq++) {
            if (seq > 0) delay = Math.max(0, delay + rnd.nextDouble(-0.6, 1.8) * (1 + 0.3 * weather));
            Instant at = corridor.scheduledArrival(sch, seq).plusMillis(Math.round(delay * 60_000));
            if (at.isAfter(now)) at = now;
            if (seq > 0) {
                try { eta.getEta(id); } catch (RuntimeException ignored) { /* seeds the forecast ledger for accuracy history */ }
            }
            Station st = corridor.station(seq);
            telemetry.ingest(new TelemetryEvent(id, EventType.STATION_ARRIVAL, seq, at, st.lat(), st.lon(),
                    Math.round(delay * 100.0) / 100.0, weather, 5 + rnd.nextDouble(0, 20)));
        }
        Sim sim = new Sim();
        sim.seq = k;
        sim.lastSentDelay = Math.round(delay * 100.0) / 100.0;
        if (k == corridor.lastSeq()) {
            sim.finishedAt = now;
        } else {
            plan(sim, sch, now, delay, weather, 10);
        }
        sims.put(id, sim);
    }

    /** Plans departure and expected arrival of the leg following sim.seq. */
    private void plan(Sim sim, TrainSchedule sch, Instant arrivedAt, double delay, int weather, double gap) {
        ThreadLocalRandom rnd = ThreadLocalRandom.current();
        Station here = corridor.station(sim.seq);
        Station next = corridor.station(sim.seq + 1);
        double dwell = Math.max(0.5, here.schedDwellMin() - 0.6 * Math.min(delay, Math.max(0, here.schedDwellMin() - 0.5)));
        Instant depart = arrivedAt.plusMillis(Math.round(dwell * 60_000));
        Instant schedDep = corridor.scheduledDeparture(sch, sim.seq);
        sim.departTime = depart.isBefore(schedDep) ? schedDep : depart;
        double factor = 0.93 + 0.07 * weather + (gap < 6 ? 0.02 * (6 - gap) : 0) + rnd.nextGaussian() * 0.03;
        Instant expected = sim.departTime.plusMillis(Math.round(next.schedRunMin() * Math.max(0.7, factor) * 60_000));
        Instant schedNext = corridor.scheduledArrival(sch, sim.seq + 1);
        sim.expectedArrival = expected.isBefore(schedNext) ? schedNext : expected;
        if (sim.expectedArrival.isBefore(arrivedAt.plusSeconds(60))) sim.expectedArrival = arrivedAt.plusSeconds(60);
    }

    @Scheduled(initialDelayString = "${eta.demo.tick-ms:15000}", fixedDelayString = "${eta.demo.tick-ms:15000}")
    public void tick() {
        Instant now = clock.instant();
        for (Map.Entry<String, Sim> entry : sims.entrySet()) {
            String id = entry.getKey();
            Sim sim = entry.getValue();
            if (control.isMuted(id)) continue;
            try {
                tickTrain(id, sim, now);
            } catch (RuntimeException ex) {
                log.warn("demo tick failed for {}: {}", id, ex.getMessage());
            }
        }
    }

    private void tickTrain(String id, Sim sim, Instant now) {
        ThreadLocalRandom rnd = ThreadLocalRandom.current();
        Optional<TrainState> cur = store.find(id);
        if (cur.isEmpty()) return;
        TrainState st = cur.get();
        TrainSchedule sch = corridor.schedule(id).orElseThrow();

        if (sim.seq >= corridor.lastSeq()) {
            if (sim.finishedAt != null && now.isAfter(sim.finishedAt.plusSeconds(60))) restart(id, sim, now);
            return;
        }
        // adopt externally injected changes (hold / delay edits) and let them cascade
        if (Math.abs(st.delayMin() - sim.lastSentDelay) > 1.0) {
            long shift = Math.round((st.delayMin() - sim.lastSentDelay) * 60_000);
            sim.expectedArrival = sim.expectedArrival.plusMillis(shift);
            if (sim.departTime.isAfter(now)) sim.departTime = sim.departTime.plusMillis(shift);
            sim.lastSentDelay = st.delayMin();
        }

        if (!now.isBefore(sim.expectedArrival)) {
            sim.seq++;
            double delay = Duration.between(corridor.scheduledArrival(sch, sim.seq), now).toMillis() / 60_000.0;
            double gap = Math.max(1.5, Math.min(30, st.precedingTrainGapMin() + rnd.nextDouble(-2, 2)));
            Station s = corridor.station(sim.seq);
            telemetry.ingest(new TelemetryEvent(id, EventType.STATION_ARRIVAL, sim.seq, now, s.lat(), s.lon(),
                    Math.round(delay * 100.0) / 100.0, st.weatherSeverity(), gap));
            sim.lastSentDelay = Math.round(delay * 100.0) / 100.0;
            if (sim.seq == corridor.lastSeq()) sim.finishedAt = now;
            else plan(sim, sch, now, Math.max(0, delay), st.weatherSeverity(), gap);
            return;
        }

        Station a = corridor.station(sim.seq);
        Station b = corridor.station(sim.seq + 1);
        double frac = 0;
        if (now.isAfter(sim.departTime)) {
            double total = Duration.between(sim.departTime, sim.expectedArrival).toMillis();
            frac = total <= 0 ? 1 : Math.max(0, Math.min(1, Duration.between(sim.departTime, now).toMillis() / total));
        }
        double delay = Duration.between(corridor.scheduledArrival(sch, sim.seq + 1), sim.expectedArrival).toMillis() / 60_000.0;
        delay = Math.round(Math.max(0, delay) * 100.0) / 100.0;
        telemetry.ingest(new TelemetryEvent(id, EventType.GPS_PING, sim.seq, now,
                a.lat() + (b.lat() - a.lat()) * frac, a.lon() + (b.lon() - a.lon()) * frac,
                delay, st.weatherSeverity(), st.precedingTrainGapMin()));
        sim.lastSentDelay = delay;
    }

    private void restart(String id, Sim sim, Instant now) {
        Instant origin = now.plusSeconds(120);
        corridor.register(id, origin);
        TrainSchedule sch = corridor.schedule(id).orElseThrow();
        Station s0 = corridor.station(0);
        telemetry.ingest(new TelemetryEvent(id, EventType.STATION_ARRIVAL, 0, now, s0.lat(), s0.lon(), 0.0, 0, 30.0));
        sim.seq = 0;
        sim.finishedAt = null;
        sim.lastSentDelay = 0.0;
        plan(sim, sch, now, 0, 0, 30);
    }
}

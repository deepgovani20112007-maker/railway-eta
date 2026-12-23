package com.railway.eta.service;

import com.railway.eta.model.EtaResponse;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Pushes a fresh ETA to every SSE subscriber of a train after each telemetry event. */
@Service
public class StreamService {
    private static final Logger log = LoggerFactory.getLogger(StreamService.class);
    private static final long TIMEOUT_MS = 10 * 60 * 1000L;

    private final EtaService eta;
    private final Map<String, List<SseEmitter>> emitters = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    public StreamService(EtaService eta) { this.eta = eta; }

    public SseEmitter subscribe(String trainId) {
        EtaResponse initial = eta.getEta(trainId); // throws TrainNotFoundException before any emitter exists
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        List<SseEmitter> list = emitters.computeIfAbsent(trainId, k -> new CopyOnWriteArrayList<>());
        list.add(emitter);
        Runnable cleanup = () -> list.remove(emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(() -> { cleanup.run(); emitter.complete(); });
        emitter.onError(e -> cleanup.run());
        executor.submit(() -> send(trainId, emitter, initial));
        return emitter;
    }

    public void onTrainUpdated(String trainId) {
        List<SseEmitter> list = emitters.get(trainId);
        if (list == null || list.isEmpty()) return;
        executor.submit(() -> {
            try {
                EtaResponse r = eta.getEta(trainId);
                for (SseEmitter e : list) send(trainId, e, r);
            } catch (RuntimeException ex) {
                log.warn("stream push failed for train={}: {}", trainId, ex.getMessage());
            }
        });
    }

    /** Periodic keep-alive comment so proxies keep idle streams open and dead sockets are pruned promptly. */
    @Scheduled(fixedDelay = 25_000)
    public void heartbeat() {
        emitters.forEach((trainId, list) -> {
            for (SseEmitter emitter : list) {
                try {
                    emitter.send(SseEmitter.event().comment("keep-alive"));
                } catch (IOException | IllegalStateException ex) {
                    removeAndComplete(trainId, emitter);
                }
            }
        });
    }

    private void send(String trainId, SseEmitter emitter, EtaResponse r) {
        try {
            emitter.send(SseEmitter.event().name("eta").id(String.valueOf(r.lastEventId())).data(r, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            removeAndComplete(trainId, emitter);
        }
    }

    private void removeAndComplete(String trainId, SseEmitter emitter) {
        List<SseEmitter> list = emitters.get(trainId);
        if (list != null) list.remove(emitter);
        try {
            emitter.complete();
        } catch (Exception ignored) { /* already completed */ }
    }

    @PreDestroy
    void shutdown() { executor.shutdownNow(); }
}

package com.railway.eta.store;

import com.railway.eta.model.AccuracyRecord;
import com.railway.eta.model.TrainState;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "eta.store.type", havingValue = "memory", matchIfMissing = true)
public class InMemoryTrainStateStore implements TrainStateStore {
    private static final int MAX_ACCURACY = 200;
    private final Map<String, TrainState> states = new ConcurrentHashMap<>();
    private final Map<String, List<AccuracyRecord>> accuracy = new ConcurrentHashMap<>();

    @Override public Optional<TrainState> find(String trainId) { return Optional.ofNullable(states.get(trainId)); }

    @Override public void save(TrainState state) { states.put(state.trainId(), state); }

    @Override public List<TrainState> findAll() { return new ArrayList<>(states.values()); }

    @Override
    public void appendAccuracy(String trainId, AccuracyRecord record) {
        List<AccuracyRecord> list = accuracy.computeIfAbsent(trainId, k -> new ArrayList<>());
        synchronized (list) {
            list.add(record);
            if (list.size() > MAX_ACCURACY) list.remove(0);
        }
    }

    @Override
    public List<AccuracyRecord> accuracy(String trainId) {
        List<AccuracyRecord> list = accuracy.get(trainId);
        if (list == null) return List.of();
        synchronized (list) { return new ArrayList<>(list); }
    }
}

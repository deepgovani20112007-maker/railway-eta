package com.railway.eta.store;

import com.railway.eta.model.AccuracyRecord;
import com.railway.eta.model.TrainState;
import java.util.List;
import java.util.Optional;

/** Persistence abstraction. In-memory by default; set eta.store.type=redis to swap in Redis. */
public interface TrainStateStore {
    Optional<TrainState> find(String trainId);
    void save(TrainState state);
    List<TrainState> findAll();
    void appendAccuracy(String trainId, AccuracyRecord record);
    List<AccuracyRecord> accuracy(String trainId);
}

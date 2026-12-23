package com.railway.eta.store;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.railway.eta.model.AccuracyRecord;
import com.railway.eta.model.TrainState;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/** Redis adapter: train states in one hash, accuracy history in a capped list per train. */
@Component
@ConditionalOnProperty(name = "eta.store.type", havingValue = "redis")
public class RedisTrainStateStore implements TrainStateStore {
    private static final String STATES = "eta:trains";
    private static final String ACC_PREFIX = "eta:accuracy:";
    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;

    public RedisTrainStateStore(StringRedisTemplate redis, ObjectMapper mapper) {
        this.redis = redis;
        this.mapper = mapper;
    }

    @Override
    public Optional<TrainState> find(String trainId) {
        Object raw = redis.opsForHash().get(STATES, trainId);
        return raw == null ? Optional.empty() : Optional.of(read(raw.toString(), TrainState.class));
    }

    @Override
    public void save(TrainState state) { redis.opsForHash().put(STATES, state.trainId(), write(state)); }

    @Override
    public List<TrainState> findAll() {
        return redis.opsForHash().values(STATES).stream().map(o -> read(o.toString(), TrainState.class)).toList();
    }

    @Override
    public void appendAccuracy(String trainId, AccuracyRecord record) {
        String key = ACC_PREFIX + trainId;
        redis.opsForList().rightPush(key, write(record));
        redis.opsForList().trim(key, -200, -1);
    }

    @Override
    public List<AccuracyRecord> accuracy(String trainId) {
        List<String> raw = redis.opsForList().range(ACC_PREFIX + trainId, 0, -1);
        return raw == null ? List.of() : raw.stream().map(s -> read(s, AccuracyRecord.class)).toList();
    }

    private String write(Object o) {
        try { return mapper.writeValueAsString(o); }
        catch (JsonProcessingException e) { throw new IllegalStateException("serialize failed", e); }
    }

    private <T> T read(String json, Class<T> type) {
        try { return mapper.readValue(json, type); }
        catch (JsonProcessingException e) { throw new IllegalStateException("deserialize failed", e); }
    }
}

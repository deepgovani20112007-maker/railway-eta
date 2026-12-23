package com.railway.eta.config;

import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "eta")
public record AppProperties(Inference inference, Store store, Demo demo, Stale stale, Cache cache, Cors cors) {
    public record Inference(String baseUrl, Duration connectTimeout, Duration readTimeout, String apiKey) {}
    public record Store(String type) {}
    public record Demo(boolean enabled, int trainCount, long tickMs) {}
    public record Stale(long thresholdSeconds) {}
    public record Cache(Duration ttl, long maxSize) {}
    public record Cors(List<String> allowedOrigins) {}
}

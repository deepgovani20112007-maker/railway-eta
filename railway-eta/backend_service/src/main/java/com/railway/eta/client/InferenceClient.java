package com.railway.eta.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class InferenceClient {
    private static final Logger log = LoggerFactory.getLogger(InferenceClient.class);
    private final RestClient rest;
    private final String apiKey;

    public InferenceClient(RestClient inferenceRestClient, com.railway.eta.config.AppProperties properties) {
        this.rest = inferenceRestClient;
        this.apiKey = properties.inference().apiKey();
    }

    public InferenceResponse predict(InferenceRequest request) {
        try {
            var call = rest.post().uri("/v1/predict-route-eta")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request);
            if (apiKey != null && !apiKey.isBlank()) {
                call.header("X-Inference-Key", apiKey);
            }
            InferenceResponse body = call.retrieve().body(InferenceResponse.class);
            if (body == null || body.stops() == null) {
                throw new InferenceUnavailableException("Empty response from inference service", null);
            }
            return body;
        } catch (RestClientException ex) {
            log.warn("inference call failed for train={}: {}", request.trainId(), ex.getMessage());
            throw new InferenceUnavailableException("Inference service unavailable: " + ex.getMessage(), ex);
        }
    }
}

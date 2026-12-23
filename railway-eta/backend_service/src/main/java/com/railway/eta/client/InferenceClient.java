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

    public InferenceClient(RestClient inferenceRestClient) { this.rest = inferenceRestClient; }

    public InferenceResponse predict(InferenceRequest request) {
        try {
            InferenceResponse body = rest.post().uri("/v1/predict-route-eta")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(InferenceResponse.class);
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

package com.railway.eta;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "eta.inference.base-url=http://127.0.0.1:19999",
        "eta.inference.connect-timeout=200ms",
        "eta.inference.read-timeout=200ms",
        "eta.demo.train-count=2",
        "eta.demo.tick-ms=600000"
})
@AutoConfigureMockMvc
class EtaGatewayIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void corridorAndTrainsEndpointsWork() throws Exception {
        mvc.perform(get("/api/corridor"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.corridorId").value("WR-MAIN"))
                .andExpect(jsonPath("$.stations", hasSize(greaterThan(2))));

        mvc.perform(get("/api/trains"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].trainId").value("WR101"));

        mvc.perform(get("/api/trains/WR101"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trainId").value("WR101"));

        mvc.perform(get("/api/trains/NO_SUCH_TRAIN"))
                .andExpect(status().isNotFound());
    }

    @Test
    void etaFallsBackWhenInferenceUnavailableAndWhatIfWorks() throws Exception {
        mvc.perform(get("/api/trains/WR101/eta"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trainId").value("WR101"))
                .andExpect(jsonPath("$.source").value("NAIVE_FALLBACK"))
                .andExpect(jsonPath("$.stops", hasSize(greaterThan(0))));

        mvc.perform(post("/api/trains/WR101/what-if")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"weatherSeverity\":2,\"precedingTrainGapMin\":4,\"holdMin\":5}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.baseline.trainId").value("WR101"))
                .andExpect(jsonPath("$.scenario.weatherSeverity").value(2));

        mvc.perform(get("/api/trains/WR101/accuracy"))
                .andExpect(status().isOk());
    }

    @Test
    void telemetryAndMuteEndpointsWork() throws Exception {
        mvc.perform(post("/api/trains/telemetry")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainId\":\"WR101\",\"eventType\":\"GPS_PING\",\"stationSeq\":0,\"delayMin\":3.5,\"weatherSeverity\":1,\"precedingTrainGapMin\":8}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.trainId").value("WR101"))
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        mvc.perform(post("/api/demo/trains/WR101/mute").param("muted", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trainId").value("WR101"))
                .andExpect(jsonPath("$.muted").value(true));
    }

    @Test
    void corsAllowsConfiguredOriginAndRejectsUnknownOrigin() throws Exception {
        mvc.perform(options("/api/trains")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Content-Type"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));

        mvc.perform(options("/api/trains")
                        .header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }
}

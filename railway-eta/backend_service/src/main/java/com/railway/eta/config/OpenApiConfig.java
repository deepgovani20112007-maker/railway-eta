package com.railway.eta.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {
    @Bean
    public OpenAPI etaOpenApi() {
        return new OpenAPI().info(new Info()
                .title("Train ETA Gateway")
                .version("1.0.0")
                .description("Ingests train telemetry and serves dynamic ETA forecasts backed by the LightGBM inference service, "
                        + "with a naive propagation fallback."));
    }
}

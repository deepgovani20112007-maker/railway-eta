package com.railway.eta.config;

import java.net.http.HttpClient;
import java.time.Clock;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    private static final List<String> DEFAULT_ORIGINS = List.of("http://localhost:5173", "http://127.0.0.1:5173");

    private final AppProperties props;

    public WebConfig(AppProperties props) {
        this.props = props;
    }

    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    public RestClient inferenceRestClient(AppProperties props, RestClient.Builder builder) {
        HttpClient http = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(props.inference().connectTimeout())
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(props.inference().readTimeout());
        return builder.baseUrl(props.inference().baseUrl()).requestFactory(factory).build();
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        List<String> configured = props.cors() != null && props.cors().allowedOrigins() != null
                ? props.cors().allowedOrigins().stream().map(String::trim).filter(s -> !s.isEmpty() && !s.equals("*")).toList()
                : List.of();
        String[] origins = (configured.isEmpty() ? DEFAULT_ORIGINS : configured).toArray(String[]::new);
        registry.addMapping("/api/**")
                .allowedOrigins(origins)
                .allowedMethods("GET", "POST", "OPTIONS")
                .allowedHeaders("Content-Type", "Accept", "Cache-Control", "Last-Event-ID", "X-Request-Id")
                .exposedHeaders("X-Request-Id")
                .maxAge(3600);
    }
}

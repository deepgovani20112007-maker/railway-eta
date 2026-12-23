package com.railway.eta.service;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Lets the dashboard silence a simulated feed to demonstrate the Stale state. */
@Component
public class DemoControl {
    private final Set<String> muted = ConcurrentHashMap.newKeySet();

    public void setMuted(String trainId, boolean value) {
        if (value) muted.add(trainId); else muted.remove(trainId);
    }

    public boolean isMuted(String trainId) { return muted.contains(trainId); }
}

package com.pediatricsai.previsit.edgeai;

import com.getcapacitor.JSObject;
import java.util.List;
import org.json.JSONArray;

public class EdgeAiStatusSnapshot {
    private final String platform;
    private final String runtime;
    private final String backend;
    private final boolean nativeBridgeAvailable;
    private final boolean initialized;
    private final boolean modelLoaded;
    private final List<String> supportedFeatures;
    private final List<String> notes;

    public EdgeAiStatusSnapshot(
        String platform,
        String runtime,
        String backend,
        boolean nativeBridgeAvailable,
        boolean initialized,
        boolean modelLoaded,
        List<String> supportedFeatures,
        List<String> notes
    ) {
        this.platform = platform;
        this.runtime = runtime;
        this.backend = backend;
        this.nativeBridgeAvailable = nativeBridgeAvailable;
        this.initialized = initialized;
        this.modelLoaded = modelLoaded;
        this.supportedFeatures = supportedFeatures;
        this.notes = notes;
    }

    public JSObject toJsObject() {
        JSObject object = new JSObject();
        object.put("platform", platform);
        object.put("runtime", runtime);
        object.put("backend", backend);
        object.put("nativeBridgeAvailable", nativeBridgeAvailable);
        object.put("initialized", initialized);
        object.put("modelLoaded", modelLoaded);
        object.put("supportedFeatures", new JSONArray(supportedFeatures));
        object.put("notes", new JSONArray(notes));
        return object;
    }
}

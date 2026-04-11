package com.pediatricsai.previsit.edgeai;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import org.json.JSONException;

public class EdgeAiEmbedding {
    private final boolean ok;
    private final float[] embedding;
    private final String runtime;
    private final String backend;
    private final String message;

    public EdgeAiEmbedding(boolean ok, float[] embedding, String runtime, String backend, String message) {
        this.ok = ok;
        this.embedding = embedding != null ? embedding : new float[0];
        this.runtime = runtime;
        this.backend = backend;
        this.message = message;
    }

    public JSObject toJsObject() {
        JSObject json = new JSObject();
        json.put("ok", ok);
        json.put("runtime", runtime);
        json.put("backend", backend);
        json.put("message", message);

        JSArray array = new JSArray();
        for (float value : embedding) {
            try {
                array.put(value);
            } catch (JSONException ignored) {
                // Skip malformed values while still returning remaining embedding entries.
            }
        }
        json.put("embedding", array);
        return json;
    }
}

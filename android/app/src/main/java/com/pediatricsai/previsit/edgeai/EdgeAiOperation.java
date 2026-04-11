package com.pediatricsai.previsit.edgeai;

import com.getcapacitor.JSObject;

public class EdgeAiOperation {
    private final boolean ok;
    private final String message;
    private final String runtime;
    private final String backend;

    public EdgeAiOperation(boolean ok, String message, String runtime, String backend) {
        this.ok = ok;
        this.message = message;
        this.runtime = runtime;
        this.backend = backend;
    }

    public JSObject toJsObject() {
        JSObject object = new JSObject();
        object.put("ok", ok);
        object.put("message", message);
        object.put("runtime", runtime);
        object.put("backend", backend);
        return object;
    }
}

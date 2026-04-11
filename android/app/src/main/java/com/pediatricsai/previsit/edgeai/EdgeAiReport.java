package com.pediatricsai.previsit.edgeai;

import com.getcapacitor.JSObject;

public class EdgeAiReport {
    private final boolean ok;
    private final String report;
    private final String runtime;
    private final String backend;
    private final String message;

    public EdgeAiReport(boolean ok, String report, String runtime, String backend, String message) {
        this.ok = ok;
        this.report = report;
        this.runtime = runtime;
        this.backend = backend;
        this.message = message;
    }

    public JSObject toJsObject() {
        JSObject object = new JSObject();
        object.put("ok", ok);
        object.put("report", report);
        object.put("runtime", runtime);
        object.put("backend", backend);
        object.put("message", message);
        return object;
    }
}

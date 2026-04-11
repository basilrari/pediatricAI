package com.pediatricsai.previsit.edgeai;

public interface LiteRtEngine {
    EdgeAiStatusSnapshot getStatus();
    EdgeAiOperation initialize(LiteRtOptions options);
    EdgeAiOperation warmup();
    EdgeAiReport generateReport(String inputText, String patientContext);
    EdgeAiEmbedding embedText(String inputText);
}

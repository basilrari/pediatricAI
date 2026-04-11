package com.pediatricsai.previsit.edgeai;

public class LiteRtOptions {
    private final String modelId;
    private final String modelAssetPath;
    private final String preferredBackend;
    private final int maxOutputTokens;
    private final boolean streamingEnabled;

    public LiteRtOptions(
        String modelId,
        String modelAssetPath,
        String preferredBackend,
        int maxOutputTokens,
        boolean streamingEnabled
    ) {
        this.modelId = modelId;
        this.modelAssetPath = modelAssetPath;
        this.preferredBackend = preferredBackend;
        this.maxOutputTokens = maxOutputTokens;
        this.streamingEnabled = streamingEnabled;
    }

    public String getModelId() {
        return modelId;
    }

    public String getModelAssetPath() {
        return modelAssetPath;
    }

    public String getPreferredBackend() {
        return preferredBackend;
    }

    public int getMaxOutputTokens() {
        return maxOutputTokens;
    }

    public boolean isStreamingEnabled() {
        return streamingEnabled;
    }
}

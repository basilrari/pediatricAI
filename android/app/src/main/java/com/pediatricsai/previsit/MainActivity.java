package com.pediatricsai.previsit;

import android.os.Bundle;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;
import com.pediatricsai.previsit.edgeai.PediatricsAiEdgeAiPlugin;
import com.pediatricsai.previsit.edgeai.PediatricsAiTranscriptionPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PediatricsAiEdgeAiPlugin.class);
        registerPlugin(PediatricsAiTranscriptionPlugin.class);
        super.onCreate(savedInstanceState);

        // Keep edge-to-edge rendering without forcing hidden status bars.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    }
}

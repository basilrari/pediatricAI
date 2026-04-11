package com.pediatricsai.previsit;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.pediatricsai.previsit.edgeai.PediatricsAiEdgeAiPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PediatricsAiEdgeAiPlugin.class);
        super.onCreate(savedInstanceState);
    }
}

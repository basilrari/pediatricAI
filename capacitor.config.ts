import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
	appId: 'com.pediatricsai.previsit',
	appName: 'PediatricsAI',
	webDir: 'build',
	android: {
		allowMixedContent: false
	}
};

export default config;

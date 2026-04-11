import { registerPlugin } from '@capacitor/core';

import type {
	EdgeAiInitOptions,
	EdgeAiOperationResult,
	EdgeAiReportResult,
	EdgeAiStatus
} from './types';

export interface EdgeAiBridgePlugin {
	getStatus(): Promise<EdgeAiStatus>;
	initialize(options: EdgeAiInitOptions): Promise<EdgeAiOperationResult>;
	warmup(): Promise<EdgeAiOperationResult>;
	generateReport(options: {
		inputText: string;
		patientContext?: string;
	}): Promise<EdgeAiReportResult>;
}

export const EdgeAiBridge = registerPlugin<EdgeAiBridgePlugin>('PediatricsAiEdgeAi', {
	web: () => import('./web').then((module) => new module.EdgeAiBridgeWeb())
});

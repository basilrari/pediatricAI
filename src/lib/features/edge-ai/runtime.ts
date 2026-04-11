import { Capacitor } from '@capacitor/core';

import { EdgeAiBridge } from './plugin';
import type {
	EdgeAiInitOptions,
	EdgeAiEmbeddingResult,
	EdgeAiOperationResult,
	EdgeAiReportResult,
	EdgeAiStatus
} from './types';

export async function loadEdgeAiStatus(): Promise<EdgeAiStatus> {
	return EdgeAiBridge.getStatus();
}

export async function initializeEdgeAiRuntime(
	options: EdgeAiInitOptions
): Promise<EdgeAiOperationResult> {
	return EdgeAiBridge.initialize(options);
}

export async function warmupEdgeAiRuntime(): Promise<EdgeAiOperationResult> {
	return EdgeAiBridge.warmup();
}

export async function generateEdgeAiReport(options: {
	inputText: string;
	patientContext?: string;
}): Promise<EdgeAiReportResult> {
	return EdgeAiBridge.generateReport(options);
}

export async function embedEdgeAiText(options: {
	inputText: string;
}): Promise<EdgeAiEmbeddingResult> {
	return EdgeAiBridge.embedText(options);
}

export function describeEdgeAiReadiness(status: EdgeAiStatus): string {
	if (!status.nativeBridgeAvailable) {
		return 'Web shell ready. The Android edge AI bridge activates inside Capacitor.';
	}

	if (!status.initialized) {
		return 'Native bridge ready. Model runtime has not been initialized yet.';
	}

	if (!status.modelLoaded) {
		return 'Native runtime initialized. Complete model warmup before generation.';
	}

	return `Native runtime loaded on ${Capacitor.getPlatform()} with backend ${status.backend}.`;
}

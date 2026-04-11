export type EdgeAiPlatform = 'web' | 'android' | 'ios';
export type EdgeAiRuntime = 'stub' | 'litert';
export type EdgeAiBackend = 'stub' | 'cpu' | 'gpu' | 'nnapi';

export interface EdgeAiInitOptions {
	modelId?: string;
	modelAssetPath?: string;
	preferredBackend?: Exclude<EdgeAiBackend, 'stub'>;
	maxOutputTokens?: number;
	enableStreaming?: boolean;
}

export interface EdgeAiOperationResult {
	ok: boolean;
	message: string;
	runtime: EdgeAiRuntime;
	backend: EdgeAiBackend;
}

export interface EdgeAiReportResult {
	ok: boolean;
	report: string;
	runtime: EdgeAiRuntime;
	backend: EdgeAiBackend;
	message?: string;
}

export interface EdgeAiEmbeddingResult {
	ok: boolean;
	embedding: number[];
	runtime: EdgeAiRuntime;
	backend: EdgeAiBackend;
	message?: string;
}

export interface EdgeAiStatus {
	platform: EdgeAiPlatform;
	runtime: EdgeAiRuntime;
	backend: EdgeAiBackend;
	nativeBridgeAvailable: boolean;
	initialized: boolean;
	modelLoaded: boolean;
	supportedFeatures: string[];
	notes: string[];
}

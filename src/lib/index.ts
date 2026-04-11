export { edgeAiState } from './features/edge-ai/store';
export {
	describeEdgeAiReadiness,
	embedEdgeAiText,
	generateEdgeAiReport,
	initializeEdgeAiRuntime,
	loadEdgeAiStatus,
	warmupEdgeAiRuntime
} from './features/edge-ai/runtime';
export {
	GEMMA_ANDROID_ASSET_PATH,
	GEMMA_ANDROID_MODEL_FILE,
	GEMMA_DEFAULT_MODEL_ID,
	GEMMA_MODEL_REPOSITORY,
	GEMMA_MODEL_REVISION,
	GEMMA_WEB_ASSET_PATH,
	GEMMA_WEB_MODEL_FILE
} from './features/edge-ai/model-config';
export { EdgeAiBridge } from './features/edge-ai/plugin';
export type {
	EdgeAiBackend,
	EdgeAiEmbeddingResult,
	EdgeAiInitOptions,
	EdgeAiOperationResult,
	EdgeAiPlatform,
	EdgeAiReportResult,
	EdgeAiRuntime,
	EdgeAiStatus
} from './features/edge-ai/types';

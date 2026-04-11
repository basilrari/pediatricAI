import { writable } from 'svelte/store';

import {
	describeEdgeAiReadiness,
	initializeEdgeAiRuntime,
	loadEdgeAiStatus,
	warmupEdgeAiRuntime
} from './runtime';
import type { EdgeAiInitOptions, EdgeAiOperationResult, EdgeAiStatus } from './types';

export interface EdgeAiState {
	status: EdgeAiStatus | null;
	lastOperation: EdgeAiOperationResult | null;
	summary: string;
	loading: boolean;
	error: string | null;
}

const initialState: EdgeAiState = {
	status: null,
	lastOperation: null,
	summary: 'Bridge not checked yet.',
	loading: false,
	error: null
};

function normalizeError(error: unknown): string {
	return error instanceof Error ? error.message : 'Unknown edge AI error.';
}

function createEdgeAiStore() {
	const { subscribe, update, set } = writable<EdgeAiState>(initialState);

	async function refresh() {
		update((state) => ({ ...state, loading: true, error: null }));

		try {
			const status = await loadEdgeAiStatus();

			update((state) => ({
				...state,
				status,
				summary: describeEdgeAiReadiness(status),
				loading: false
			}));
		} catch (error) {
			update((state) => ({
				...state,
				loading: false,
				error: normalizeError(error)
			}));
		}
	}

	async function initialize(options: EdgeAiInitOptions) {
		update((state) => ({ ...state, loading: true, error: null }));

		try {
			const lastOperation = await initializeEdgeAiRuntime(options);
			const status = await loadEdgeAiStatus();

			update((state) => ({
				...state,
				lastOperation,
				status,
				summary: describeEdgeAiReadiness(status),
				loading: false
			}));
		} catch (error) {
			update((state) => ({
				...state,
				loading: false,
				error: normalizeError(error)
			}));
		}
	}

	async function warmup() {
		update((state) => ({ ...state, loading: true, error: null }));

		try {
			const lastOperation = await warmupEdgeAiRuntime();
			const status = await loadEdgeAiStatus();

			update((state) => ({
				...state,
				lastOperation,
				status,
				summary: describeEdgeAiReadiness(status),
				loading: false
			}));
		} catch (error) {
			update((state) => ({
				...state,
				loading: false,
				error: normalizeError(error)
			}));
		}
	}

	return {
		subscribe,
		refresh,
		initialize,
		warmup,
		reset: () => set(initialState)
	};
}

export const edgeAiState = createEdgeAiStore();

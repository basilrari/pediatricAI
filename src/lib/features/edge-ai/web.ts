import { WebPlugin } from '@capacitor/core';

import {
	GEMMA_ANDROID_ASSET_PATH,
	GEMMA_DEFAULT_MODEL_ID,
	GEMMA_MODEL_REPOSITORY
} from './model-config';
import type { EdgeAiBridgePlugin } from './plugin';
import type {
	EdgeAiInitOptions,
	EdgeAiEmbeddingResult,
	EdgeAiOperationResult,
	EdgeAiReportResult,
	EdgeAiStatus
} from './types';

let initialized = false;
let modelLoaded = false;
let selectedBackend: EdgeAiStatus['backend'] = 'stub';
let selectedModelId = GEMMA_DEFAULT_MODEL_ID;
let selectedModelPath = '';

export class EdgeAiBridgeWeb extends WebPlugin implements EdgeAiBridgePlugin {
	private readonly embeddingSize = 256;

	async getStatus(): Promise<EdgeAiStatus> {
		return {
			platform: 'web',
			runtime: 'stub',
			backend: selectedBackend,
			nativeBridgeAvailable: false,
			initialized,
			modelLoaded,
			supportedFeatures: ['svelte shell', 'capacitor bridge contract', 'stub runtime'],
			notes: [
				'Web mode uses a stubbed edge AI bridge.',
				`Latest requested model: ${selectedModelId}.`,
				`Android asset target: ${GEMMA_ANDROID_ASSET_PATH}.`,
				`Model repository: ${GEMMA_MODEL_REPOSITORY}.`,
				selectedModelPath
					? `Current model path: ${selectedModelPath}`
					: 'No downloaded model selected yet.'
			]
		};
	}

	async initialize(options: EdgeAiInitOptions): Promise<EdgeAiOperationResult> {
		modelLoaded = false;
		selectedBackend = options.preferredBackend ?? 'stub';
		selectedModelId = options.modelId ?? selectedModelId;
		selectedModelPath = options.modelAssetPath ?? '';

		if (!selectedModelPath) {
			initialized = false;

			return {
				ok: false,
				message: 'No downloaded model file was provided.',
				runtime: 'stub',
				backend: selectedBackend
			};
		}

		try {
			const response = await fetch(selectedModelPath);

			if (!response.ok) {
				initialized = false;

				return {
					ok: false,
					message: `Model file could not be opened: ${response.status} ${response.statusText}.`,
					runtime: 'stub',
					backend: selectedBackend
				};
			}

			initialized = true;
		} catch (error) {
			initialized = false;

			return {
				ok: false,
				message: error instanceof Error ? error.message : 'Unable to open the downloaded model.',
				runtime: 'stub',
				backend: selectedBackend
			};
		}

		return {
			ok: true,
			message: `Model file is available for ${selectedModelId}.`,
			runtime: 'stub',
			backend: selectedBackend
		};
	}

	async warmup(): Promise<EdgeAiOperationResult> {
		if (!initialized || !selectedModelPath) {
			modelLoaded = false;

			return {
				ok: false,
				message: 'Initialize the runtime with a real model file before loading it.',
				runtime: 'stub',
				backend: selectedBackend
			};
		}

		try {
			const response = await fetch(selectedModelPath);
			const blob = await response.blob();
			modelLoaded = blob.size > 0;
		} catch {
			modelLoaded = false;
		}

		return {
			ok: modelLoaded,
			message: modelLoaded
				? 'Downloaded model file opened successfully.'
				: 'The downloaded model file could not be read.',
			runtime: 'stub',
			backend: selectedBackend
		};
	}

	async generateReport(options: {
		inputText: string;
		patientContext?: string;
	}): Promise<EdgeAiReportResult> {
		if (!modelLoaded) {
			return {
				ok: false,
				report: '',
				runtime: 'stub',
				backend: selectedBackend,
				message: 'Model is not loaded yet.'
			};
		}

		const summary = [
			'# Pediatric Pre-Visit Summary (Demo)',
			'',
			`Patient context: ${options.patientContext ?? 'Not provided.'}`,
			'',
			'Parent-reported note:',
			options.inputText,
			'',
			'Assessment:',
			'- Mild symptoms reported with no immediate red-flag details in this note.',
			'- Continue hydration, monitor fever/respiratory distress, and review in pediatric visit.',
			'',
			'Plan:',
			'- Capture symptom timeline and medication response.',
			'- Confirm allergy history and prior reactions.',
			'- Escalate to urgent care if breathing difficulty or persistent high fever occurs.'
		].join('\n');

		return {
			ok: true,
			report: summary,
			runtime: 'stub',
			backend: selectedBackend
		};
	}

	async embedText(options: { inputText: string }): Promise<EdgeAiEmbeddingResult> {
		const normalized = options.inputText.trim();
		if (!normalized) {
			return {
				ok: false,
				embedding: [],
				runtime: 'stub',
				backend: selectedBackend,
				message: 'inputText is required.'
			};
		}

		const vector = new Array<number>(this.embeddingSize).fill(0);
		const tokens = normalized.toLowerCase().split(/\s+/);

		for (const token of tokens) {
			let hash = 2166136261;
			for (let index = 0; index < token.length; index += 1) {
				hash ^= token.charCodeAt(index);
				hash = Math.imul(hash, 16777619);
			}
			const slot = Math.abs(hash) % this.embeddingSize;
			vector[slot] += 1;
		}

		const magnitude = Math.hypot(...vector);
		const normalizedVector =
			magnitude > 0 ? vector.map((value) => Number((value / magnitude).toFixed(6))) : vector;

		return {
			ok: true,
			embedding: normalizedVector,
			runtime: 'stub',
			backend: selectedBackend,
			message: 'Stub embedding generated on-device.'
		};
	}
}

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
const VOICE_NOTE_CLASSIFY_PREFIX = '[[VOICE_NOTE_CLASSIFY_JSON]]';

function extractVoiceNoteFromPrompt(prompt: string) {
	const match = prompt.match(/Voice note:\s*([\s\S]*)$/i);
	return (match?.[1] ?? prompt).trim();
}

function classifyVoiceNoteCategory(noteText: string) {
	const normalized = noteText.toLowerCase();
	if (
		normalized.includes('dose') ||
		normalized.includes('dosage') ||
		normalized.includes('medicine') ||
		normalized.includes('medication') ||
		normalized.includes('antibiotic')
	) {
		return {
			category: 'prescription_update',
			title: 'Prescription update',
			source: 'prescriptions',
			reason: 'Medication-related terms were detected.'
		} as const;
	}

	if (
		normalized.includes('allergy') ||
		normalized.includes('milestone') ||
		normalized.includes('special need') ||
		normalized.includes('baseline')
	) {
		return {
			category: 'clinical_status_update',
			title: 'Clinical status update',
			source: 'clinical_status',
			reason: 'Baseline or clinical-status terms were detected.'
		} as const;
	}

	if (
		normalized.includes('cough') ||
		normalized.includes('fever') ||
		normalized.includes('vomit') ||
		normalized.includes('pain') ||
		normalized.includes('symptom') ||
		normalized.includes('since')
	) {
		return {
			category: 'symptom_timeline_update',
			title: 'Symptom timeline update',
			source: 'symptom_timeline',
			reason: 'Symptom progression terms were detected.'
		} as const;
	}

	return {
		category: 'clinical_transcription_update',
		title: 'Clinical transcription',
		source: 'transcriptions',
		reason: 'No strong category signal was detected. Defaulting to clinical transcription.'
	} as const;
}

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

		if (options.inputText.startsWith(VOICE_NOTE_CLASSIFY_PREFIX)) {
			const prompt = options.inputText.replace(VOICE_NOTE_CLASSIFY_PREFIX, '').trim();
			const noteText = extractVoiceNoteFromPrompt(prompt);
			const decision = classifyVoiceNoteCategory(noteText);
			const summary = noteText.slice(0, 140) || 'Voice note captured.';
			const tableRows =
				decision.category === 'symptom_timeline_update'
					? [
							{ key: 'symptom_description', value: summary },
							{ key: 'severity_score', value: '3' },
							{ key: 'is_emergency', value: 'false' },
							{ key: 'observed_at', value: new Date().toISOString() }
					  ]
					: decision.category === 'prescription_update'
						? [
								{ key: 'med_name', value: 'Not specified' },
								{ key: 'dosage_frequency', value: 'Not specified' },
								{ key: 'start_date', value: new Date().toISOString().slice(0, 10) },
								{ key: 'end_date', value: '' },
								{ key: 'notes', value: summary },
								{ key: 'issued_at', value: new Date().toISOString() }
						  ]
						: decision.category === 'clinical_status_update'
							? [
									{ key: 'allergies', value: 'No update' },
									{ key: 'special_needs_status', value: 'No update' },
									{ key: 'developmental_milestones_achieved', value: 'No update' },
									{ key: 'source_type', value: 'voice_note' },
									{ key: 'recorded_at', value: new Date().toISOString() }
							  ]
							: [
									{ key: 'doctor_name', value: 'Parent voice note' },
									{ key: 'raw_text', value: noteText },
									{ key: 'created_at', value: new Date().toISOString() }
							  ];

			return {
				ok: true,
				report: JSON.stringify(
					{
						category: decision.category,
						title: decision.title,
						summary,
						confidence: 0.66,
						reason: decision.reason,
						table_rows: tableRows
					},
					null,
					2
				),
				runtime: 'stub',
				backend: selectedBackend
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

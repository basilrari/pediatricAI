import { get, writable } from 'svelte/store';

import {
	edgeAiState,
	generateEdgeAiReport,
	GEMMA_DEFAULT_MODEL_ID
} from '$lib';
import {
	downloadGemmaModel,
	getExistingDownloadedModel,
	type DownloadedModelDescriptor
} from '$lib/features/edge-ai/download';
import {
	captureCameraPhoto,
	pickFilesFromInput,
	sharePassportSummary,
	startVoiceCapture as beginVoiceCapture,
	stopVoiceCapture as finishVoiceCapture,
	type PickedFileResult
} from '$lib/features/media/device';
import {
	capturePresets,
	initialGrowthMetrics,
	initialReports,
	patient,
	type GrowthMetric,
	type InputMode,
	type ReportItem
} from '$lib/mock/previsit';

export type StartupStage = 'idle' | 'downloading' | 'downloaded' | 'loading' | 'ready';

export interface DemoState {
	startupChecked: boolean;
	startupStage: StartupStage;
	downloadProgress: number;
	modelBytes: number;
	modelTotalBytes: number;
	downloadedModel: DownloadedModelDescriptor | null;
	transcriptionText: string;
	inputMode: InputMode;
	isCapturing: boolean;
	latestCaptureLabel: string;
	recordedAudioUrl: string;
	recordedAudioDurationMs: number;
	capturedPhotoUrl: string;
	uploadedFiles: PickedFileResult[];
	reports: ReportItem[];
	growthMetrics: GrowthMetric[];
	developmentNotes: string;
	generatedReport: string;
	reportError: string;
	isGeneratingReport: boolean;
	isSharing: boolean;
	toastMessage: string;
	toastVisible: boolean;
}

const initialState: DemoState = {
	startupChecked: false,
	startupStage: 'idle',
	downloadProgress: 0,
	modelBytes: 0,
	modelTotalBytes: 0,
	downloadedModel: null,
	transcriptionText: capturePresets[0].text,
	inputMode: 'voice',
	isCapturing: false,
	latestCaptureLabel: capturePresets[0].label,
	recordedAudioUrl: '',
	recordedAudioDurationMs: 0,
	capturedPhotoUrl: '',
	uploadedFiles: [],
	reports: initialReports.map((report) => ({ ...report })),
	growthMetrics: initialGrowthMetrics.map((metric) => ({ ...metric })),
	developmentNotes:
		'Leo is asking more questions, enjoys picture books, and has been tolerating daycare transitions better this week.',
	generatedReport: '',
	reportError: '',
	isGeneratingReport: false,
	isSharing: false,
	toastMessage: '',
	toastVisible: false
};

export const appState = writable<DemoState>(initialState);

let toastTimeout: ReturnType<typeof setTimeout> | null = null;

function showToast(message: string) {
	appState.update((state) => ({ ...state, toastMessage: message, toastVisible: true }));

	if (toastTimeout) clearTimeout(toastTimeout);
	toastTimeout = setTimeout(() => {
		appState.update((state) => ({ ...state, toastVisible: false }));
	}, 2400);
}

async function cancelCaptureMedia() {
	const state = get(appState);
	if (!state.isCapturing) return;

	try {
		await finishVoiceCapture();
	} catch {
		// ignore
	}

	appState.update((next) => ({ ...next, isCapturing: false }));
}

export const appActions = {
	showToast,
	patient,
	async initializeStartupState() {
		await edgeAiState.refresh();
		const downloadedModel = await getExistingDownloadedModel();
		const currentStatus = get(edgeAiState).status;

		appState.update((state) => ({
			...state,
			startupChecked: true,
			downloadedModel,
			modelBytes: downloadedModel?.bytes ?? 0,
			modelTotalBytes: downloadedModel?.bytes ?? 0,
			startupStage: currentStatus?.modelLoaded ? 'ready' : downloadedModel ? 'downloaded' : 'idle'
		}));
	},
	async downloadModel() {
		const state = get(appState);
		if (state.startupStage === 'downloading' || state.startupStage === 'loading') return;
		if (state.startupStage === 'downloaded' && state.downloadedModel) {
			showToast('Model already downloaded. Tap Load model.');
			return;
		}

		appState.update((next) => ({
			...next,
			startupStage: 'downloading',
			downloadProgress: 0,
			modelTotalBytes: 0
		}));

		try {
			const downloadedModel = await downloadGemmaModel((progress) => {
				appState.update((next) => ({
					...next,
					downloadProgress: progress.progress,
					modelBytes: progress.bytes,
					modelTotalBytes: progress.contentLength
				}));
			});

			appState.update((next) => ({
				...next,
				downloadedModel,
				startupStage: 'downloaded'
			}));
			showToast(`Gemma model downloaded (${formatBytes(downloadedModel.bytes)}).`);
		} catch (error) {
			appState.update((next) => ({
				...next,
				startupStage: next.downloadedModel ? 'downloaded' : 'idle'
			}));
			showToast(error instanceof Error ? error.message : 'Model download failed.');
		}
	},
	async loadModel() {
		const state = get(appState);
		if (state.startupStage !== 'downloaded' || !state.downloadedModel) return;

		appState.update((next) => ({ ...next, startupStage: 'loading' }));
		await edgeAiState.initialize({
			modelId: GEMMA_DEFAULT_MODEL_ID,
			modelAssetPath: state.downloadedModel.localPath,
			preferredBackend: 'cpu',
			maxOutputTokens: 512,
			enableStreaming: true
		});

		if (!get(edgeAiState).lastOperation?.ok) {
			appState.update((next) => ({ ...next, startupStage: 'downloaded' }));
			showToast(get(edgeAiState).lastOperation?.message ?? 'Model initialization failed.');
			return;
		}

		await edgeAiState.warmup();
		await edgeAiState.refresh();

		if (get(edgeAiState).status?.modelLoaded) {
			appState.update((next) => ({ ...next, startupStage: 'ready' }));
			showToast('Model loaded successfully.');
			return;
		}

		appState.update((next) => ({ ...next, startupStage: 'downloaded' }));
		showToast('Model load did not complete.');
	},
	async choosePreset(presetId: string) {
		const preset = capturePresets.find((entry) => entry.id === presetId) ?? capturePresets[0];
		await cancelCaptureMedia();
		appState.update((state) => ({
			...state,
			inputMode: preset.mode,
			transcriptionText: preset.text,
			latestCaptureLabel: preset.label,
			recordedAudioUrl: '',
			recordedAudioDurationMs: 0,
			capturedPhotoUrl: ''
		}));
	},
	async startOrStopVoiceCapture() {
		const state = get(appState);

		if (state.isCapturing) {
			try {
				const recording = await finishVoiceCapture();
				appState.update((next) => ({
					...next,
					isCapturing: false,
					recordedAudioUrl: recording.audioUrl,
					recordedAudioDurationMs: recording.durationMs,
					latestCaptureLabel: 'Recorded voice note'
				}));
				showToast('Voice note recorded.');
			} catch (error) {
				showToast(error instanceof Error ? error.message : 'Could not stop recording.');
			}

			return;
		}

		await cancelCaptureMedia();
		try {
			await beginVoiceCapture();
			appState.update((next) => ({
				...next,
				inputMode: 'voice',
				isCapturing: true,
				recordedAudioUrl: '',
				recordedAudioDurationMs: 0,
				latestCaptureLabel: 'Recording in progress',
				transcriptionText:
					'Audio recording is active. Tap Voice Note again to stop, then refine this note.'
			}));
			showToast('Recording started.');
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Microphone capture failed.');
		}
	},
	async capturePhotoSummary() {
		await cancelCaptureMedia();
		try {
			const photo = await captureCameraPhoto();
			appState.update((state) => ({
				...state,
				inputMode: 'photo',
				capturedPhotoUrl: photo.previewUrl,
				latestCaptureLabel: 'Camera capture attached',
				transcriptionText:
					'Captured a symptom image. Add your pediatric observation before saving the note.'
			}));
			showToast('Photo captured.');
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Camera capture failed.');
		}
	},
	async cancelCapture() {
		await cancelCaptureMedia();
		const state = get(appState);
		const preset = capturePresets.find((entry) => entry.mode === state.inputMode) ?? capturePresets[0];
		appState.update((next) => ({
			...next,
			transcriptionText: preset.text,
			latestCaptureLabel: preset.label,
			recordedAudioUrl: '',
			recordedAudioDurationMs: 0,
			capturedPhotoUrl: '',
			isCapturing: false
		}));
	},
	saveCapture() {
		const state = get(appState);
		const summary = createCaptureSummary(state);
		const newReport: ReportItem = {
			id: `local-${Date.now()}`,
			title:
				state.inputMode === 'voice'
					? state.recordedAudioUrl
						? 'Recorded voice symptom capture'
						: 'Voice symptom note'
					: state.capturedPhotoUrl
						? 'Camera symptom capture'
						: 'Photo symptom note',
			subtitle: summary,
			timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
			icon: state.inputMode === 'voice' ? 'mic' : 'photo_camera',
			tone: state.inputMode === 'voice' ? 'primary' : 'secondary'
		};

		appState.update((next) => ({
			...next,
			reports: [newReport, ...next.reports].slice(0, 6),
			generatedReport: '',
			reportError: ''
		}));
	},
	async addUpdateAndGenerateReport() {
		const state = get(appState);
		const summary = createCaptureSummary(state);
		const newReport: ReportItem = {
			id: `local-${Date.now()}`,
			title:
				state.inputMode === 'voice'
					? state.recordedAudioUrl
						? 'Recorded voice symptom capture'
						: 'Voice symptom note'
					: state.capturedPhotoUrl
						? 'Camera symptom capture'
						: 'Photo symptom note',
			subtitle: summary,
			timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
			icon: state.inputMode === 'voice' ? 'mic' : 'photo_camera',
			tone: state.inputMode === 'voice' ? 'primary' : 'secondary'
		};

		appState.update((next) => ({
			...next,
			reports: [newReport, ...next.reports].slice(0, 6),
			generatedReport: '',
			reportError: ''
		}));

		await appActions.generateReport();
	},
	async uploadExternalReport(input: HTMLInputElement | null) {
		if (!input) return;

		try {
			const files = await pickFilesFromInput(input);
			if (!files.length) return;

			const uploadedReports = files.map<ReportItem>((file) => ({
				id: `upload-${file.id}`,
				title: file.name,
				subtitle: `Uploaded ${file.type || 'document'} • ${formatBytes(file.size)}`,
				timeLabel: 'Just now',
				icon: file.type.startsWith('image/') ? 'image' : 'draft',
				tone: 'tertiary'
			}));

			appState.update((state) => ({
				...state,
				uploadedFiles: [...files, ...state.uploadedFiles].slice(0, 6),
				reports: [...uploadedReports, ...state.reports].slice(0, 6)
			}));
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Upload failed.');
		}
	},
	async sharePassport() {
		const state = get(appState);
		try {
			appState.update((next) => ({ ...next, isSharing: true }));
			await sharePassportSummary({
				title: `${patient.name} Pre-Visit Summary`,
				text: [
					`${patient.fullName} • ${patient.ageLabel}`,
					`Allergies: ${patient.allergies.join(', ')}`,
					`Latest summary: ${state.reports[0]?.subtitle ?? 'None yet'}`,
					`Development notes: ${state.developmentNotes}`
				].join('\n')
			});
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Sharing failed.');
		} finally {
			appState.update((next) => ({ ...next, isSharing: false }));
		}
	},
	async generateReport() {
		if (!get(edgeAiState).status?.modelLoaded) {
			showToast('Load the model first.');
			return;
		}

		const state = get(appState);
		appState.update((next) => ({ ...next, isGeneratingReport: true, reportError: '' }));

		try {
			const result = await generateEdgeAiReport({
				inputText: state.transcriptionText || state.reports[0]?.subtitle || '',
				patientContext: `${patient.fullName} (${patient.ageLabel})`
			});

			if (!result.ok || !result.report.trim()) {
				appState.update((next) => ({
					...next,
					reportError: result.message || 'Model did not return output.'
				}));
				return;
			}

			appState.update((next) => ({ ...next, generatedReport: result.report, reportError: '' }));
		} catch (error) {
			appState.update((next) => ({
				...next,
				reportError: error instanceof Error ? error.message : 'Generation failed.'
			}));
		} finally {
			appState.update((next) => ({ ...next, isGeneratingReport: false }));
		}
	},
	updateTranscription(text: string) {
		appState.update((state) => ({ ...state, transcriptionText: text }));
	},
	updateDevelopmentNotes(text: string) {
		appState.update((state) => ({ ...state, developmentNotes: text }));
	}
};

function createCaptureSummary(state: DemoState) {
	const base = state.transcriptionText.trim().slice(0, 110);

	if (state.inputMode === 'voice' && state.recordedAudioUrl) {
		return `${base || 'Recorded voice note saved.'} • Audio ${Math.round(state.recordedAudioDurationMs / 1000)}s`;
	}

	if (state.inputMode === 'photo' && state.capturedPhotoUrl) {
		return `${base || 'Captured image saved.'} • Photo attached`;
	}

	return base || 'New pediatric note saved.';
}

export function formatBytes(bytes: number) {
	if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

	const units = ['B', 'KB', 'MB', 'GB'];
	let value = bytes;
	let index = 0;

	while (value >= 1024 && index < units.length - 1) {
		value /= 1024;
		index += 1;
	}

	return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

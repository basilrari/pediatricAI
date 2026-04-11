import { get, writable } from 'svelte/store';

import {
	edgeAiState,
	embedEdgeAiText,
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
	type CapturePreset,
	type GrowthMetric,
	type InputMode,
	type NextVisitCard,
	type PatientProfile,
	type ReportItem
} from '$lib/features/demo/domain';
import { hydrateDocumentsWithEmbeddings } from '$lib/features/rag/embed-cache';
import { loadCsvTablesFromCsv, loadRagDocumentsFromCsv } from '$lib/features/rag/csv-ingest';
import { embedTextWithMiniLm, preloadMiniLmModel } from '$lib/features/rag/embedding-provider';
import { buildRagContextBundle } from '$lib/features/rag/prompt-context';
import { inferChildIdFromDocuments, retrieveTopMatches } from '$lib/features/rag/retrieval';
import type { RagDocument } from '$lib/features/rag/types';
import {
	getStoreSnapshotFromDb,
	saveStoreSnapshotToDb,
	type PersistedStoreSnapshot
} from '$lib/features/store-db/local';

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
	patientProfile: PatientProfile;
	nextVisitCard: NextVisitCard;
	reports: ReportItem[];
	growthMetrics: GrowthMetric[];
	developmentNotes: string;
	generatedReport: string;
	reportError: string;
	isGeneratingReport: boolean;
	isSharing: boolean;
	toastMessage: string;
	toastVisible: boolean;
	ragReady: boolean;
	ragContextLines: string[];
	ragError: string;
	reportDetailsById: Record<string, string[]>;
	reportTableById: Record<string, Array<{ key: string; value: string }>>;
	csvTablesBySource: Record<string, { columns: string[]; rows: string[][] }>;
	selectedReportId: string | null;
	miniLmDebug: {
		enabled: boolean;
		status: 'idle' | 'preloading' | 'running' | 'ready' | 'error';
		running: boolean;
		ready: boolean;
		lastEvent: string;
		lastSuccessAt: string;
		lastError: string;
	};
}

const MINI_LM_DEBUG_ENABLED = (import.meta.env.VITE_DEBUG_MINILM ?? 'true') === 'true';
const SOURCE_TO_ICON = {
	transcriptions: 'description',
	symptom_timeline: 'stethoscope',
	prescriptions: 'medication',
	clinical_status: 'monitor_heart',
	child_profile: 'badge',
	biometrics: 'monitor_weight'
} as const;

const SOURCE_TO_TONE = {
	transcriptions: 'primary',
	symptom_timeline: 'secondary',
	prescriptions: 'tertiary',
	clinical_status: 'primary',
	child_profile: 'secondary',
	biometrics: 'tertiary'
} as const satisfies Record<RagDocument['sourceTable'], ReportItem['tone']>;

const csvTablesAtBoot = loadCsvTablesFromCsv();
const csvDocumentsAtBoot = loadRagDocumentsFromCsv();
const defaultPatientProfile = buildPatientProfileFromCsvTables(csvTablesAtBoot);
const defaultNextVisitCard = buildNextVisitCardFromDocuments(csvDocumentsAtBoot);
const defaultCsvState = deriveCsvState(csvDocumentsAtBoot, csvTablesAtBoot);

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
	patientProfile: defaultPatientProfile,
	nextVisitCard: defaultNextVisitCard,
	reports: defaultCsvState?.reports ?? [],
	growthMetrics: defaultCsvState?.growthMetrics ?? [],
	developmentNotes:
		'Leo is asking more questions, enjoys picture books, and has been tolerating daycare transitions better this week.',
	generatedReport: '',
	reportError: '',
	isGeneratingReport: false,
	isSharing: false,
	toastMessage: '',
	toastVisible: false,
	ragReady: false,
	ragContextLines: [],
	ragError: '',
	reportDetailsById: defaultCsvState?.reportDetailsById ?? {},
	reportTableById: defaultCsvState?.reportTableById ?? {},
	csvTablesBySource: defaultCsvState?.csvTablesBySource ?? {},
	selectedReportId: defaultCsvState?.reports[0]?.id ?? null,
	miniLmDebug: {
		enabled: MINI_LM_DEBUG_ENABLED,
		status: 'idle',
		running: false,
		ready: false,
		lastEvent: 'MiniLM idle',
		lastSuccessAt: '',
		lastError: ''
	}
};

export const appState = writable<DemoState>(initialState);

let toastTimeout: ReturnType<typeof setTimeout> | null = null;
let ragDocuments: RagDocument[] = [];

function showToast(message: string) {
	appState.update((state) => ({ ...state, toastMessage: message, toastVisible: true }));

	if (toastTimeout) clearTimeout(toastTimeout);
	toastTimeout = setTimeout(() => {
		appState.update((state) => ({ ...state, toastVisible: false }));
	}, 2400);
}

async function ensureRagReady() {
	if (ragDocuments.length > 0) return ragDocuments;

	const csvTables = loadCsvTablesFromCsv();
	appState.update((state) => ({
		...state,
		csvTablesBySource: Object.fromEntries(
			csvTables.map((table) => [table.sourceTable, { columns: table.columns, rows: table.rows }])
		)
	}));

	const baseDocuments = loadRagDocumentsFromCsv();
	ragDocuments = await hydrateDocumentsWithEmbeddings(baseDocuments, embedTextForRag);

	seedStateFromCsvDocuments(ragDocuments);

	appState.update((state) => ({
		...state,
		ragReady: ragDocuments.some((doc) => Array.isArray(doc.embedding) && doc.embedding.length > 0),
		ragError: ''
	}));

	return ragDocuments;
}

async function hydrateStateFromStoreDb() {
	const snapshot = await getStoreSnapshotFromDb();
	if (snapshot && isCsvSnapshot(snapshot)) {
		applyStoreSnapshot(snapshot);
		return;
	}

	const csvTables = loadCsvTablesFromCsv();
	const documents = loadRagDocumentsFromCsv();
	const derived = deriveCsvState(documents, csvTables);
	if (!derived) return;

	const fallbackSelected = derived.reports[0]?.id ?? null;
	const seedSnapshot: PersistedStoreSnapshot = {
		patientProfile: derived.patientProfile,
		nextVisitCard: derived.nextVisitCard,
		reports: derived.reports,
		growthMetrics: derived.growthMetrics,
		reportDetailsById: derived.reportDetailsById,
		reportTableById: derived.reportTableById,
		csvTablesBySource: derived.csvTablesBySource,
		selectedReportId: fallbackSelected
	};

	applyStoreSnapshot(seedSnapshot);
	await saveStoreSnapshotToDb(seedSnapshot);
}

function isCsvSnapshot(snapshot: PersistedStoreSnapshot) {
	const hasCsvTables = Object.keys(snapshot.csvTablesBySource).length > 0;
	const hasCsvReports = snapshot.reports.some((report) => report.id.startsWith('csv-'));
	const hasPatient = Boolean(snapshot.patientProfile?.fullName);
	return hasCsvTables && hasCsvReports && hasPatient;
}

function applyStoreSnapshot(snapshot: PersistedStoreSnapshot) {
	appState.update((state) => ({
		...state,
		patientProfile: snapshot.patientProfile ?? state.patientProfile,
		nextVisitCard: snapshot.nextVisitCard ?? state.nextVisitCard,
		reports: snapshot.reports.length ? snapshot.reports : state.reports,
		growthMetrics: snapshot.growthMetrics.length ? snapshot.growthMetrics : state.growthMetrics,
		reportDetailsById: { ...state.reportDetailsById, ...snapshot.reportDetailsById },
		reportTableById: { ...state.reportTableById, ...snapshot.reportTableById },
		csvTablesBySource: Object.keys(snapshot.csvTablesBySource).length
			? snapshot.csvTablesBySource
			: state.csvTablesBySource,
		selectedReportId: snapshot.selectedReportId ?? state.selectedReportId
	}));
}

async function persistCurrentStoreSnapshot() {
	const state = get(appState);
	const snapshot: PersistedStoreSnapshot = {
		patientProfile: state.patientProfile,
		nextVisitCard: state.nextVisitCard,
		reports: state.reports,
		growthMetrics: state.growthMetrics,
		reportDetailsById: state.reportDetailsById,
		reportTableById: state.reportTableById,
		csvTablesBySource: state.csvTablesBySource,
		selectedReportId: state.selectedReportId
	};
	await saveStoreSnapshotToDb(snapshot);
}

async function embedTextForRag(inputText: string) {
	if (MINI_LM_DEBUG_ENABLED) {
		appState.update((state) => ({
			...state,
			miniLmDebug: {
				...state.miniLmDebug,
				status: 'running',
				running: true,
				lastEvent: 'MiniLM embedding is running...'
			}
		}));
	}

	try {
		const miniLmEmbedding = await embedTextWithMiniLm(inputText);
		if (miniLmEmbedding.length > 0) {
			if (MINI_LM_DEBUG_ENABLED) {
				const now = new Date().toLocaleString();
				appState.update((state) => ({
					...state,
					miniLmDebug: {
						...state.miniLmDebug,
						status: 'ready',
						running: false,
						ready: true,
						lastEvent: 'MiniLM embedding finished successfully.',
						lastSuccessAt: now,
						lastError: ''
					}
				}));
			}
			return miniLmEmbedding;
		}
	} catch {
		if (MINI_LM_DEBUG_ENABLED) {
			appState.update((state) => ({
				...state,
				miniLmDebug: {
					...state.miniLmDebug,
					status: 'error',
					running: false,
					ready: false,
					lastEvent: 'MiniLM failed; using fallback embedding.',
					lastError: 'MiniLM embedding failed'
				}
			}));
		}
		// Fallback is handled below for runtimes where transformers.js cannot initialize.
	}

	const embeddingResult = await embedEdgeAiText({ inputText });
	return embeddingResult.ok ? embeddingResult.embedding : [];
}

function seedStateFromCsvDocuments(documents: RagDocument[]) {
	const csvTables = loadCsvTablesFromCsv();
	const derived = deriveCsvState(documents, csvTables);
	if (!derived) return;

	appState.update((state) => ({
		...state,
		patientProfile: derived.patientProfile,
		nextVisitCard: derived.nextVisitCard,
		reports: derived.reports.length ? derived.reports : state.reports,
		growthMetrics: derived.growthMetrics.length ? derived.growthMetrics : state.growthMetrics,
		reportDetailsById: { ...state.reportDetailsById, ...derived.reportDetailsById },
		reportTableById: { ...state.reportTableById, ...derived.reportTableById },
		csvTablesBySource: Object.keys(derived.csvTablesBySource).length
			? derived.csvTablesBySource
			: state.csvTablesBySource,
		selectedReportId: derived.reports[0]?.id ?? state.selectedReportId
	}));
}

function deriveCsvState(
	documents: RagDocument[],
	csvTables: ReturnType<typeof loadCsvTablesFromCsv>
): Omit<PersistedStoreSnapshot, 'selectedReportId'> | null {
	const childId = resolveActiveChildId(documents);
	if (!childId) return null;

	const childDocuments = documents.filter((doc) => doc.childId === childId);
	const csvReports = childDocuments
		.filter((doc) =>
			doc.sourceTable === 'transcriptions' ||
			doc.sourceTable === 'symptom_timeline' ||
			doc.sourceTable === 'prescriptions' ||
			doc.sourceTable === 'clinical_status'
		)
		.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
		.slice(0, 6);

	const reportDetailsById: Record<string, string[]> = {};
	const reportTableById: Record<string, Array<{ key: string; value: string }>> = {};
	const reports: ReportItem[] = csvReports.map((doc) => {
		const reportId = `csv-${doc.sourceTable}-${doc.id}`;
		reportDetailsById[reportId] = buildReportDetails(doc);
		reportTableById[reportId] = buildReportTableRows(doc);
		return {
			id: reportId,
			title: buildReportTitle(doc),
			subtitle: doc.text.slice(0, 110) || 'Clinical entry',
			timeLabel: formatTimestampLabel(doc.timestamp),
			icon: SOURCE_TO_ICON[doc.sourceTable],
			tone: SOURCE_TO_TONE[doc.sourceTable]
		};
	});

	const growthMetrics = buildGrowthMetricsFromCsv(childDocuments);
	const patientProfile = buildPatientProfileFromCsvTables(csvTables);
	const nextVisitCard = buildNextVisitCardFromDocuments(childDocuments);
	const csvTablesBySource = Object.fromEntries(
		csvTables.map((table) => [table.sourceTable, { columns: table.columns, rows: table.rows }])
	);

	return {
		patientProfile,
		nextVisitCard,
		reports,
		growthMetrics,
		reportDetailsById,
		reportTableById,
		csvTablesBySource
	};
}

function buildPatientProfileFromCsvTables(csvTables: ReturnType<typeof loadCsvTablesFromCsv>): PatientProfile {
	const childProfile = csvTables.find((table) => table.sourceTable === 'child_profile');
	const columns = childProfile?.columns ?? [];
	const firstRow = childProfile?.rows[0] ?? [];
	const row = Object.fromEntries(columns.map((column, index) => [column, firstRow[index] ?? '']));

	const fullName = String(row.full_name || row.name || 'Child');
	const firstName = fullName.split(' ')[0] || 'Child';
	const dobRaw = String(row.dob || row.date_of_birth || '');
	const dobDate = new Date(dobRaw);
	const ageLabel = Number.isNaN(dobDate.getTime()) ? 'Pediatric' : `${calculateYears(dobDate)} Years`;
	const bloodType = String(row.blood_group || row.blood_type || 'Unknown');

	return {
		id: String(row.child_id || firstName.toLowerCase()),
		name: firstName,
		fullName,
		ageLabel,
		greeting: "Everything looks calm today. I'm ready to help with your pre-visit summary.",
		dob: dobRaw || 'Not available',
		bloodType,
		allergies: ['No documented allergies'],
		avatarUrl:
			'https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=900&q=80'
	};
}

function buildNextVisitCardFromDocuments(documents: RagDocument[]): NextVisitCard {
	const latest = [...documents]
		.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
	if (!latest) {
		return {
			eyebrow: 'Next visit',
			title: 'No visit entries yet',
			body: 'Data will appear here once clinical records are available in your local database.'
		};
	}
	return {
		eyebrow: 'Next visit',
		title: `Review latest ${latest.sourceTable.replaceAll('_', ' ')} record`,
		body: latest.text.slice(0, 140) || 'Clinical summary available in reports.'
	};
}

function calculateYears(dob: Date) {
	const now = new Date();
	let years = now.getFullYear() - dob.getFullYear();
	const beforeBirthday =
		now.getMonth() < dob.getMonth() ||
		(now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
	if (beforeBirthday) years -= 1;
	return Math.max(0, years);
}

function buildReportTitle(document: RagDocument) {
	const metadata = document.metadata;
	if (document.sourceTable === 'prescriptions') {
		const medication = metadata.medication_name || metadata.medicine || metadata.rx_name;
		return medication ? `Prescription: ${String(medication)}` : 'Prescription update';
	}
	if (document.sourceTable === 'symptom_timeline') {
		return 'Symptom timeline update';
	}
	if (document.sourceTable === 'clinical_status') {
		return 'Clinical status check';
	}
	return 'Clinical transcription';
}

function buildReportDetails(document: RagDocument) {
	const metadataLines = Object.entries(document.metadata)
		.filter(([, value]) => value !== null && String(value).trim().length > 0)
		.slice(0, 6)
		.map(([key, value]) => `${key.replaceAll('_', ' ')}: ${String(value)}`);
	return [`Source: ${document.sourceTable}`, ...metadataLines];
}

function buildReportTableRows(document: RagDocument) {
	return Object.entries(document.metadata)
		.filter(([, value]) => value !== null && String(value).trim().length > 0)
		.map(([key, value]) => ({ key, value: String(value) }));
}

function resolveActiveChildId(documents: RagDocument[], patientProfile: PatientProfile = defaultPatientProfile) {
	const inferred =
		inferChildIdFromDocuments({ documents, patientName: patientProfile.fullName }) ||
		inferChildIdFromDocuments({ documents, patientName: patientProfile.name });
	if (inferred) return inferred;

	const counts = new Map<string, number>();
	for (const doc of documents) {
		counts.set(doc.childId, (counts.get(doc.childId) ?? 0) + 1);
	}
	return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function buildGrowthMetricsFromCsv(documents: RagDocument[]): GrowthMetric[] {
	const biometricDocs = documents
		.filter((doc) => doc.sourceTable === 'biometrics')
		.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
	if (!biometricDocs.length) return [];

	const weightSeries = pickNumericSeries(biometricDocs, ['weight_kg', 'weight', 'wt_kg', 'wt']);
	const heightSeries = pickNumericSeries(biometricDocs, ['height_cm', 'height', 'ht_cm', 'height_m']);
	const headSeries = pickNumericSeries(biometricDocs, ['head_circumference_cm', 'head_cm', 'hc_cm']);

	return [
		{
			id: 'weight',
			label: 'Weight',
			value: valueWithUnit(weightSeries.at(-1), 'kg'),
			subtitle: 'latest',
			icon: 'monitor_weight',
			tone: 'primary',
			trendBars: toTrendBars(weightSeries)
		},
		{
			id: 'height',
			label: 'Height',
			value: valueWithUnit(heightSeries.at(-1), 'cm'),
			subtitle: 'latest',
			icon: 'straighten',
			tone: 'secondary',
			trendBars: toTrendBars(heightSeries)
		},
		{
			id: 'head',
			label: 'Head Circumference',
			value: valueWithUnit(headSeries.at(-1), 'cm'),
			subtitle: 'latest',
			icon: 'face',
			tone: 'tertiary',
			trendBars: toTrendBars(headSeries)
		}
	];
}

function pickNumericSeries(documents: RagDocument[], keys: string[]) {
	const values: number[] = [];
	for (const document of documents) {
		for (const key of keys) {
			const value = document.metadata[key];
			const numeric = Number(value);
			if (Number.isFinite(numeric) && numeric > 0) {
				values.push(numeric);
				break;
			}
		}
	}
	return values.length ? values : [0];
}

function valueWithUnit(value: number | undefined, unit: string) {
	if (!value || !Number.isFinite(value)) return `N/A ${unit}`;
	return `${value.toFixed(1)} ${unit}`;
}

function toTrendBars(series: number[]) {
	const values = series.filter((value) => Number.isFinite(value) && value > 0).slice(-6);
	if (!values.length) return [30, 42, 50, 58, 70, 82];

	const min = Math.min(...values);
	const max = Math.max(...values);
	if (min === max) return values.map((_, index) => 42 + index * 8);

	return values.map((value) => Math.round(28 + ((value - min) / (max - min)) * 66));
}

function formatTimestampLabel(timestamp: string) {
	const parsed = new Date(timestamp);
	if (Number.isNaN(parsed.getTime())) return 'Recent';
	return parsed.toLocaleDateString([], { month: 'short', day: 'numeric' });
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
	get patient() {
		return get(appState).patientProfile;
	},
	async initializeStartupState() {
		await edgeAiState.refresh();
		const downloadedModel = await getExistingDownloadedModel();
		const currentStatus = get(edgeAiState).status;

		try {
			await hydrateStateFromStoreDb();
		} catch {
			// Ignore DB hydration failures and continue with in-memory fallback.
		}

		appState.update((state) => ({
			...state,
			startupChecked: true,
			downloadedModel,
			modelBytes: downloadedModel?.bytes ?? 0,
			modelTotalBytes: downloadedModel?.bytes ?? 0,
			startupStage: currentStatus?.modelLoaded ? 'ready' : downloadedModel ? 'downloaded' : 'idle'
		}));

		void ensureRagReady().catch((error) => {
			appState.update((state) => ({
				...state,
				ragReady: false,
				ragError: error instanceof Error ? error.message : 'RAG index initialization failed.'
			}));
		});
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
			if (MINI_LM_DEBUG_ENABLED) {
				appState.update((next) => ({
					...next,
					miniLmDebug: {
						...next.miniLmDebug,
						status: 'preloading',
						running: false,
						lastEvent: 'Preloading MiniLM model...'
					}
				}));
			}

			try {
				await preloadMiniLmModel();
			} catch (error) {
				appState.update((next) => ({ ...next, startupStage: 'downloaded' }));
				if (MINI_LM_DEBUG_ENABLED) {
					appState.update((next) => ({
						...next,
						miniLmDebug: {
							...next.miniLmDebug,
							status: 'error',
							running: false,
							ready: false,
							lastEvent: 'MiniLM preload failed.',
							lastError: error instanceof Error ? error.message : 'MiniLM preload failed'
						}
					}));
				}
				showToast(error instanceof Error ? error.message : 'MiniLM initialization failed.');
				return;
			}

			if (MINI_LM_DEBUG_ENABLED) {
				const now = new Date().toLocaleString();
				appState.update((next) => ({
					...next,
					miniLmDebug: {
						...next.miniLmDebug,
						status: 'ready',
						running: false,
						ready: true,
						lastEvent: 'MiniLM preloaded successfully.',
						lastSuccessAt: now,
						lastError: ''
					}
				}));
			}
			appState.update((next) => ({ ...next, startupStage: 'ready' }));
			showToast('Gemma + MiniLM loaded successfully.');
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
			reportDetailsById: {
				...next.reportDetailsById,
				[newReport.id]: [`Source: local`, `Note: ${summary}`]
			},
			reportTableById: {
				...next.reportTableById,
				[newReport.id]: [
					{ key: 'source', value: 'local' },
					{ key: 'note', value: summary }
				]
			},
			selectedReportId: newReport.id,
			generatedReport: '',
			reportError: ''
		}));
		void persistCurrentStoreSnapshot();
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
			reportDetailsById: {
				...next.reportDetailsById,
				[newReport.id]: [`Source: local`, `Note: ${summary}`]
			},
			reportTableById: {
				...next.reportTableById,
				[newReport.id]: [
					{ key: 'source', value: 'local' },
					{ key: 'note', value: summary }
				]
			},
			selectedReportId: newReport.id,
			generatedReport: '',
			reportError: ''
		}));
		await persistCurrentStoreSnapshot();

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
				reports: [...uploadedReports, ...state.reports].slice(0, 6),
				reportDetailsById: {
					...state.reportDetailsById,
					...Object.fromEntries(
						uploadedReports.map((report) => [
							report.id,
							['Source: upload', `File summary: ${report.subtitle}`]
						])
					)
				},
				reportTableById: {
					...state.reportTableById,
					...Object.fromEntries(
						uploadedReports.map((report) => [
							report.id,
							[
								{ key: 'source', value: 'upload' },
								{ key: 'summary', value: report.subtitle }
							]
						])
					)
				},
				selectedReportId: uploadedReports[0]?.id ?? state.selectedReportId
			}));
			await persistCurrentStoreSnapshot();
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Upload failed.');
		}
	},
	async sharePassport() {
		const state = get(appState);
		const patientProfile = state.patientProfile;
		try {
			appState.update((next) => ({ ...next, isSharing: true }));
			await sharePassportSummary({
				title: `${patientProfile.name} Pre-Visit Summary`,
				text: [
					`${patientProfile.fullName} • ${patientProfile.ageLabel}`,
					`Allergies: ${patientProfile.allergies.join(', ')}`,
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
		appState.update((next) => ({
			...next,
			isGeneratingReport: true,
			reportError: '',
			ragError: ''
		}));

		try {
			const docs = await ensureRagReady();
			const queryText = state.transcriptionText || state.reports[0]?.subtitle || '';
			const queryEmbedding = await embedTextForRag(queryText);

			let ragSummary = '';
			let ragContextLines: string[] = [];

			if (queryEmbedding.length > 0) {
				const childId = inferChildIdFromDocuments({
					documents: docs,
					patientName: state.patientProfile.fullName || state.patientProfile.name
				});
				const retrieval = retrieveTopMatches({
					documents: docs,
					queryEmbedding,
					childId
				});
				const contextBundle = buildRagContextBundle(retrieval.matches);
				ragSummary = contextBundle.patientSummary;
				ragContextLines = contextBundle.retrievedLines;
			}

			const result = await generateEdgeAiReport({
				inputText: queryText,
				patientContext: [
					`${state.patientProfile.fullName} (${state.patientProfile.ageLabel})`,
					ragSummary ? 'Retrieved chart context:' : '',
					ragSummary
				]
					.filter(Boolean)
					.join('\n\n')
			});

			if (!result.ok || !result.report.trim()) {
				appState.update((next) => ({
					...next,
					reportError: result.message || 'Model did not return output.',
					ragContextLines
				}));
				return;
			}

			appState.update((next) => ({
				...next,
				generatedReport: result.report,
				reportError: '',
				ragContextLines
			}));
		} catch (error) {
			appState.update((next) => ({
				...next,
				reportError: error instanceof Error ? error.message : 'Generation failed.',
				ragError: error instanceof Error ? error.message : 'RAG retrieval failed.'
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
	},
	openReport(reportId: string) {
		appState.update((state) => ({ ...state, selectedReportId: reportId }));
		void persistCurrentStoreSnapshot();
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

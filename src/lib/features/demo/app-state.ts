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
	type PickedFileResult
} from '$lib/features/media/device';
import {
	startLiveEnglishTranscription,
	type LiveTranscriptionSession
} from '$lib/features/media/transcription';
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
	isSavingCapture: boolean;
	capturedPhotoUrl: string;
	uploadedFiles: PickedFileResult[];
	patientProfile: PatientProfile;
	nextVisitCard: NextVisitCard;
	reports: ReportItem[];
	growthMetrics: GrowthMetric[];
	reportEmbeddingsById: Record<string, number[]>;
	voiceEntriesByReportId: Record<
		string,
		Array<{ at: string; category: string; confidence: number; note: string }>
	>;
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

export interface ReportRowSearchMatch {
	id: string;
	reportId: string;
	reportTitle: string;
	source: string;
	rowIndex: number;
	similarity: number;
	row: Array<{ key: string; value: string }>;
	preview: string;
}

interface SearchableReportRow {
	id: string;
	reportId: string;
	reportTitle: string;
	source: string;
	rowIndex: number;
	row: Array<{ key: string; value: string }>;
	text: string;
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

type VoiceReportCategory =
	| 'symptom_timeline_update'
	| 'clinical_transcription_update'
	| 'prescription_update'
	| 'clinical_status_update';

interface VoiceNoteClassificationDecision {
	category: VoiceReportCategory;
	title: string;
	summary: string;
	confidence: number;
	reason: string;
	tableRows: Array<{ key: string; value: string }>;
	rawModelOutput?: string;
}

const VOICE_NOTE_CLASSIFY_PREFIX = '[[VOICE_NOTE_CLASSIFY_JSON]]';
const VOICE_REPORT_CATEGORY_META: Record<
	VoiceReportCategory,
	{ title: string; icon: string; tone: ReportItem['tone']; source: string }
> = {
	symptom_timeline_update: {
		title: 'Symptom timeline update',
		icon: 'stethoscope',
		tone: 'secondary',
		source: 'symptom_timeline'
	},
	clinical_transcription_update: {
		title: 'Clinical transcription',
		icon: 'description',
		tone: 'primary',
		source: 'transcriptions'
	},
	prescription_update: {
		title: 'Prescription update',
		icon: 'medication',
		tone: 'tertiary',
		source: 'prescriptions'
	},
	clinical_status_update: {
		title: 'Clinical status update',
		icon: 'monitor_heart',
		tone: 'primary',
		source: 'clinical_status'
	}
};

const VOICE_CATEGORY_COLUMNS: Record<VoiceReportCategory, string[]> = {
	symptom_timeline_update: ['symptom_description', 'severity_score', 'is_emergency', 'observed_at'],
	clinical_transcription_update: ['doctor_name', 'raw_text', 'created_at'],
	prescription_update: ['med_name', 'dosage_frequency', 'start_date', 'end_date', 'notes', 'issued_at'],
	clinical_status_update: [
		'allergies',
		'special_needs_status',
		'developmental_milestones_achieved',
		'source_type',
		'recorded_at'
	]
};

const SEARCHABLE_COLUMNS_BY_SOURCE: Record<string, string[]> = {
	transcriptions: ['doctor_name', 'raw_text', 'created_at'],
	symptom_timeline: ['symptom_description', 'severity_score', 'is_emergency', 'observed_at'],
	prescriptions: ['med_name', 'dosage_frequency', 'start_date', 'end_date', 'notes', 'issued_at'],
	clinical_status: [
		'allergies',
		'special_needs_status',
		'developmental_milestones_achieved',
		'source_type',
		'recorded_at'
	]
};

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
	isSavingCapture: false,
	capturedPhotoUrl: '',
	uploadedFiles: [],
	patientProfile: defaultPatientProfile,
	nextVisitCard: defaultNextVisitCard,
	reports: defaultCsvState?.reports ?? [],
	growthMetrics: defaultCsvState?.growthMetrics ?? [],
	reportEmbeddingsById: defaultCsvState?.reportEmbeddingsById ?? {},
	voiceEntriesByReportId: defaultCsvState?.voiceEntriesByReportId ?? {},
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
let activeTranscriptionSession: LiveTranscriptionSession | null = null;
let hasHydratedStoreSnapshot = false;
const reportRowEmbeddingCache = new Map<string, number[]>();

function showToast(message: string) {
	appState.update((state) => ({ ...state, toastMessage: message, toastVisible: true }));

	if (toastTimeout) clearTimeout(toastTimeout);
	toastTimeout = setTimeout(() => {
		appState.update((state) => ({ ...state, toastVisible: false }));
	}, 2400);
}

async function ensureRagReady() {
	if (ragDocuments.length > 0) return ragDocuments;

	const baseDocuments = loadRagDocumentsFromCsv();
	ragDocuments = await hydrateDocumentsWithEmbeddings(baseDocuments, embedTextForRag);

	// Do not overwrite restored local snapshot data during startup hydration.
	if (!hasHydratedStoreSnapshot) {
		const csvTables = loadCsvTablesFromCsv();
		appState.update((state) => ({
			...state,
			csvTablesBySource: Object.fromEntries(
				csvTables.map((table) => [table.sourceTable, { columns: table.columns, rows: table.rows }])
			)
		}));

		seedStateFromCsvDocuments(ragDocuments);
	}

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
		hasHydratedStoreSnapshot = true;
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
		reportEmbeddingsById: derived.reportEmbeddingsById,
		voiceEntriesByReportId: derived.voiceEntriesByReportId,
		reportDetailsById: derived.reportDetailsById,
		reportTableById: derived.reportTableById,
		csvTablesBySource: derived.csvTablesBySource,
		selectedReportId: fallbackSelected
	};

	applyStoreSnapshot(seedSnapshot);
	await saveStoreSnapshotToDb(seedSnapshot);
	hasHydratedStoreSnapshot = true;
}

function isCsvSnapshot(snapshot: PersistedStoreSnapshot) {
	const hasCsvTables = Object.keys(snapshot.csvTablesBySource).length > 0;
	const hasPatient = Boolean(snapshot.patientProfile?.fullName);
	return hasCsvTables && hasPatient;
}

function applyStoreSnapshot(snapshot: PersistedStoreSnapshot) {
	appState.update((state) => ({
		...state,
		patientProfile: snapshot.patientProfile ?? state.patientProfile,
		nextVisitCard: snapshot.nextVisitCard ?? state.nextVisitCard,
		reports: snapshot.reports.length ? snapshot.reports : state.reports,
		growthMetrics: snapshot.growthMetrics.length ? snapshot.growthMetrics : state.growthMetrics,
		reportEmbeddingsById: {
			...state.reportEmbeddingsById,
			...(snapshot.reportEmbeddingsById ?? {})
		},
		voiceEntriesByReportId: {
			...state.voiceEntriesByReportId,
			...(snapshot.voiceEntriesByReportId ?? {})
		},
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
		reportEmbeddingsById: state.reportEmbeddingsById,
		voiceEntriesByReportId: state.voiceEntriesByReportId,
		reportDetailsById: state.reportDetailsById,
		reportTableById: state.reportTableById,
		csvTablesBySource: state.csvTablesBySource,
		selectedReportId: state.selectedReportId
	};
	await saveStoreSnapshotToDb(snapshot);
}

async function embedTextForRag(inputText: string, options: { allowFallback?: boolean } = {}) {
	const allowFallback = options.allowFallback !== false;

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

		if (!allowFallback) {
			throw new Error('MiniLM returned an empty embedding vector.');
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
		if (!allowFallback) {
			throw new Error('MiniLM embedding failed.');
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
		reportEmbeddingsById: { ...state.reportEmbeddingsById, ...derived.reportEmbeddingsById },
		voiceEntriesByReportId: { ...state.voiceEntriesByReportId, ...derived.voiceEntriesByReportId },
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
		reportEmbeddingsById: {},
		voiceEntriesByReportId: {},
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

function normalizeVoiceCategory(input: unknown): VoiceReportCategory {
	const normalized = String(input ?? '')
		.trim()
		.toLowerCase()
		.replaceAll('-', '_')
		.replaceAll(' ', '_');
	if (normalized === 'symptom_timeline_update') return 'symptom_timeline_update';
	if (normalized === 'clinical_transcription_update') return 'clinical_transcription_update';
	if (normalized === 'clinical_transcription') return 'clinical_transcription_update';
	if (normalized === 'transcriptions') return 'clinical_transcription_update';
	if (normalized === 'prescription_update') return 'prescription_update';
	if (normalized === 'prescriptions') return 'prescription_update';
	if (normalized === 'clinical_status_update') return 'clinical_status_update';
	if (normalized === 'clinical_status') return 'clinical_status_update';
	return 'clinical_transcription_update';
}

function extractJsonObject(raw: string) {
	const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? raw;
	const firstBrace = fenced.indexOf('{');
	const lastBrace = fenced.lastIndexOf('}');
	if (firstBrace === -1 || lastBrace === -1 || firstBrace >= lastBrace) return null;
	return fenced.slice(firstBrace, lastBrace + 1);
}

function sanitizeVoiceTableRows(input: unknown) {
	if (!Array.isArray(input)) return [] as Array<{ key: string; value: string }>;

	return input
		.map((entry) => {
			if (!entry || typeof entry !== 'object') return null;
			const row = entry as Record<string, unknown>;
			const key = String(row.key ?? '')
				.trim()
				.toLowerCase()
				.replaceAll(' ', '_');
			const value = String(row.value ?? '').trim();
			if (!key || !value) return null;
			return { key, value };
		})
		.filter((row): row is { key: string; value: string } => Boolean(row))
		.slice(0, 10);
}

function buildVoiceFallbackDecision(noteText: string): VoiceNoteClassificationDecision {
	const summary = noteText.slice(0, 140) || 'Voice note captured.';
	return {
		category: 'clinical_transcription_update',
		title: VOICE_REPORT_CATEGORY_META.clinical_transcription_update.title,
		summary,
		confidence: 0,
		reason: 'No reliable category was detected. Defaulted to Clinical transcription.',
		tableRows: [
			{ key: 'source', value: 'transcriptions' },
			{ key: 'note', value: summary }
		]
	};
}

function parseVoiceDecisionFromModelOutput(
	modelOutput: string,
	noteText: string
): VoiceNoteClassificationDecision | null {
	const jsonObject = extractJsonObject(modelOutput);
	if (!jsonObject) return null;

	try {
		const parsed = JSON.parse(jsonObject) as Record<string, unknown>;
		const category = normalizeVoiceCategory(parsed.category);
		const categoryMeta = VOICE_REPORT_CATEGORY_META[category];
		const summary = String(parsed.summary ?? '')
			.trim()
			.slice(0, 220);
		const confidenceRaw = Number(parsed.confidence);
		const confidence = Number.isFinite(confidenceRaw)
			? Math.max(0, Math.min(1, confidenceRaw))
			: 0;
		const reason = String(parsed.reason ?? '').trim() || 'No reason provided.';
		const modelRows = sanitizeVoiceTableRows(parsed.table_rows);
		const allowedKeys = new Set(VOICE_CATEGORY_COLUMNS[category]);
		const filteredRows = modelRows.filter((row) => allowedKeys.has(row.key));
		const tableRows = filteredRows.length
			? filteredRows
			: [
					{
						key: VOICE_CATEGORY_COLUMNS[category][0],
						value: summary || noteText.slice(0, 140) || 'Voice note captured.'
					}
				];

		return {
			category,
			title: String(parsed.title ?? '').trim() || categoryMeta.title,
			summary: summary || noteText.slice(0, 140) || categoryMeta.title,
			confidence,
			reason,
			tableRows,
			rawModelOutput: modelOutput
		};
	} catch {
		return null;
	}
}

function buildVoiceClassificationPrompt(noteText: string, patient: PatientProfile) {
	return [
		'You are a pediatric documentation classifier.',
		'Decide the best report category for a single voice symptom note.',
		'Return ONLY one JSON object. Do not return markdown.',
		'Allowed categories (MUST choose one): symptom_timeline_update, clinical_transcription_update, prescription_update, clinical_status_update.',
		'Category rules:',
		'- symptom_timeline_update: symptom onset, severity, duration, progression, fever/cough/vomiting/pain timeline.',
		'- clinical_transcription_update: general clinical narration, parent-described observations, free-text transcript content.',
		'- prescription_update: medication usage, dosage, frequency, start/stop, side effects, adherence.',
		'- clinical_status_update: allergy updates, baseline condition change, development status, risk flags.',
		'Use section column structures from existing reports:',
		'- symptom_timeline_update table_rows keys: symptom_description, severity_score, is_emergency, observed_at.',
		'- clinical_transcription_update table_rows keys: doctor_name, raw_text, created_at.',
		'- prescription_update table_rows keys: med_name, dosage_frequency, start_date, end_date, notes, issued_at.',
		'- clinical_status_update table_rows keys: allergies, special_needs_status, developmental_milestones_achieved, source_type, recorded_at.',
		'Output schema:',
		'{',
		'  "category": "<one of allowed categories>",',
		'  "title": "<doctor-friendly short title>",',
		'  "summary": "<one line summary max 140 chars>",',
		'  "confidence": <number between 0 and 1>,',
		'  "reason": "<brief explanation>",',
		'  "table_rows": [{"key":"<field>","value":"<value>"}]',
		'}',
		'Output 4-8 table_rows using ONLY allowed keys for the chosen category.',
		'Do not include technical IDs. Do not invent a new category.',
		'',
		`Patient: ${patient.fullName} (${patient.ageLabel}), blood type ${patient.bloodType}.`,
		`Voice note: ${noteText}`
	].join('\n');
}

async function classifyVoiceNoteWithGemma(
	noteText: string,
	patient: PatientProfile
): Promise<VoiceNoteClassificationDecision> {
	const fallback = buildVoiceFallbackDecision(noteText);
	if (!get(edgeAiState).status?.modelLoaded) {
		return fallback;
	}

	try {
		const modelResult = await generateEdgeAiReport({
			inputText: `${VOICE_NOTE_CLASSIFY_PREFIX}\n${buildVoiceClassificationPrompt(noteText, patient)}`,
			patientContext: `${patient.fullName} (${patient.ageLabel})`
		});
		if (!modelResult.ok || !modelResult.report.trim()) {
			return fallback;
		}

		const parsed = parseVoiceDecisionFromModelOutput(modelResult.report, noteText);
		return parsed ?? { ...fallback, rawModelOutput: modelResult.report };
	} catch {
		return fallback;
	}
}

function resolveMatchedVoiceReportId(
	state: DemoState,
	decision: VoiceNoteClassificationDecision
): string | null {
	const source = VOICE_REPORT_CATEGORY_META[decision.category].source;
	const matched = state.reports.find((report) => report.id.startsWith(`csv-${source}-`));
	if (matched) return matched.id;

	const matchedFromTables = Object.keys(state.reportTableById).find((id) =>
		id.startsWith(`csv-${source}-`)
	);
	if (matchedFromTables) return matchedFromTables;

	const transcriptionFallback = state.reports.find((report) => report.id.startsWith('csv-transcriptions-'));
	if (transcriptionFallback) return transcriptionFallback.id;

	const transcriptionFromTables = Object.keys(state.reportTableById).find((id) =>
		id.startsWith('csv-transcriptions-')
	);
	if (transcriptionFromTables) return transcriptionFromTables;

	return (
		state.reports.find((report) => report.id.startsWith('csv-'))?.id ??
		Object.keys(state.reportTableById).find((id) => id.startsWith('csv-')) ??
		null
	);
}

function upsertReportAsMostRecent(reports: ReportItem[], nextReport: ReportItem) {
	const withoutCurrent = reports.filter((report) => report.id !== nextReport.id);
	return [nextReport, ...withoutCurrent].slice(0, 6);
}

function lookupVoiceRowValue(
	rows: Array<{ key: string; value: string }>,
	key: string,
	fallbackValue = ''
) {
	return rows.find((row) => row.key === key)?.value ?? fallbackValue;
}

function buildCsvRowFromVoiceDecision(args: {
	decision: VoiceNoteClassificationDecision;
	noteText: string;
	timestampIso: string;
	patientId: string;
	columns: string[];
}) {
	const { decision, noteText, timestampIso, patientId, columns } = args;
	const dateOnly = timestampIso.slice(0, 10);
	const fallbackSummary = decision.summary || noteText.slice(0, 140);

	const rowValues: Record<string, string> = {
		child_id: patientId
	};

	if (decision.category === 'symptom_timeline_update') {
		rowValues.symptom_description = lookupVoiceRowValue(
			decision.tableRows,
			'symptom_description',
			fallbackSummary
		);
		rowValues.severity_score = lookupVoiceRowValue(decision.tableRows, 'severity_score', '3');
		rowValues.is_emergency = lookupVoiceRowValue(decision.tableRows, 'is_emergency', 'false');
		rowValues.observed_at = lookupVoiceRowValue(decision.tableRows, 'observed_at', timestampIso);
	}

	if (decision.category === 'clinical_transcription_update') {
		rowValues.doctor_name = lookupVoiceRowValue(decision.tableRows, 'doctor_name', 'Parent voice note');
		rowValues.raw_text = lookupVoiceRowValue(decision.tableRows, 'raw_text', noteText);
		rowValues.created_at = lookupVoiceRowValue(decision.tableRows, 'created_at', timestampIso);
	}

	if (decision.category === 'prescription_update') {
		rowValues.med_name = lookupVoiceRowValue(decision.tableRows, 'med_name', 'Not specified');
		rowValues.dosage_frequency = lookupVoiceRowValue(
			decision.tableRows,
			'dosage_frequency',
			'Not specified'
		);
		rowValues.start_date = lookupVoiceRowValue(decision.tableRows, 'start_date', dateOnly);
		rowValues.end_date = lookupVoiceRowValue(decision.tableRows, 'end_date', '');
		rowValues.notes = lookupVoiceRowValue(decision.tableRows, 'notes', noteText);
		rowValues.issued_at = lookupVoiceRowValue(decision.tableRows, 'issued_at', timestampIso);
	}

	if (decision.category === 'clinical_status_update') {
		rowValues.allergies = lookupVoiceRowValue(decision.tableRows, 'allergies', 'No update');
		rowValues.special_needs_status = lookupVoiceRowValue(
			decision.tableRows,
			'special_needs_status',
			'No update'
		);
		rowValues.developmental_milestones_achieved = lookupVoiceRowValue(
			decision.tableRows,
			'developmental_milestones_achieved',
			'No update'
		);
		rowValues.source_type = lookupVoiceRowValue(decision.tableRows, 'source_type', 'voice_note');
		rowValues.recorded_at = lookupVoiceRowValue(decision.tableRows, 'recorded_at', timestampIso);
	}

	return columns.map((column) => {
		const directValue = rowValues[column];
		if (typeof directValue === 'string') return directValue;
		const tableValue = lookupVoiceRowValue(decision.tableRows, column, '');
		if (tableValue) return tableValue;
		if (column === 'child_id') return patientId;
		return '';
	});
}

function isTechnicalColumn(column: string) {
	return (
		column === 'child_id' ||
		column === 'embedding' ||
		column.endsWith('_id') ||
		column === 'id'
	);
}

function getSearchColumnsForSource(source: string, columns: string[]) {
	const preferred = SEARCHABLE_COLUMNS_BY_SOURCE[source] ?? [];
	const allowed = preferred.filter((column) => columns.includes(column));
	if (allowed.length) return allowed;
	return columns.filter((column) => !isTechnicalColumn(column));
}

function resolveRepresentativeReportForSource(state: DemoState, source: string) {
	const byReportList = state.reports.find((report) => report.id.startsWith(`csv-${source}-`));
	if (byReportList) return byReportList;

	const byDetails = Object.keys(state.reportTableById).find((id) => id.startsWith(`csv-${source}-`));
	if (byDetails) {
		return {
			id: byDetails,
			title: source.replaceAll('_', ' '),
			subtitle: '',
			timeLabel: 'Recent',
			icon: SOURCE_TO_ICON[source as keyof typeof SOURCE_TO_ICON] ?? 'description',
			tone: SOURCE_TO_TONE[source as keyof typeof SOURCE_TO_TONE] ?? 'primary'
		} as ReportItem;
	}

	return null;
}

function buildSearchableReportRows(state: DemoState): SearchableReportRow[] {
	const rows: SearchableReportRow[] = [];

	for (const [source, table] of Object.entries(state.csvTablesBySource)) {
		const representative = resolveRepresentativeReportForSource(state, source);
		if (!representative) continue;

		const selectedColumns = getSearchColumnsForSource(source, table.columns);
		if (!selectedColumns.length) continue;
		const indices = selectedColumns.map((column) => table.columns.indexOf(column)).filter((index) => index >= 0);
		if (!indices.length) continue;

		table.rows.forEach((row, rowIndex) => {
			const pairs = indices
				.map((index) => ({ key: table.columns[index], value: String(row[index] ?? '').trim() }))
				.filter((entry) => entry.value.length > 0);
			if (!pairs.length) return;

			const text = pairs.map((entry) => `${entry.key}: ${entry.value}`).join(' | ');
			rows.push({
				id: `${representative.id}-row-${rowIndex}`,
				reportId: representative.id,
				reportTitle: representative.title,
				source,
				rowIndex,
				row: pairs,
				text
			});
		});
	}

	for (const report of state.reports.filter((entry) => !entry.id.startsWith('csv-'))) {
		const pairs =
			state.reportTableById[report.id]?.filter((row) => !isTechnicalColumn(row.key) && row.value.trim()) ?? [];
		if (!pairs.length) continue;

		rows.push({
			id: `${report.id}-row-0`,
			reportId: report.id,
			reportTitle: report.title,
			source: 'local',
			rowIndex: 0,
			row: pairs,
			text: pairs.map((entry) => `${entry.key}: ${entry.value}`).join(' | ')
		});
	}

	return rows;
}

function cosineSimilarity(left: number[], right: number[]) {
	const size = Math.min(left.length, right.length);
	if (!size) return 0;

	let dot = 0;
	let leftNorm = 0;
	let rightNorm = 0;
	for (let index = 0; index < size; index += 1) {
		const l = left[index];
		const r = right[index];
		dot += l * r;
		leftNorm += l * l;
		rightNorm += r * r;
	}
	if (leftNorm === 0 || rightNorm === 0) return 0;
	return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

function getRowValue(row: Array<{ key: string; value: string }>, key: string) {
	return row.find((entry) => entry.key === key)?.value?.trim() ?? '';
}

function cleanModelReplyText(raw: string) {
	const unfenced = raw.replace(/```(?:json|markdown|md|text)?/gi, '').replace(/```/g, '');
	return unfenced.replace(/\n{3,}/g, '\n\n').trim();
}

function buildReportSearchReplyFallback(queryText: string, matches: ReportRowSearchMatch[]) {
	const topMatch = matches[0];
	if (!topMatch) {
		return 'I could not find a matching report row yet.';
	}

	const topScore = Math.round(topMatch.similarity * 100);
	const topDoctor = getRowValue(topMatch.row, 'doctor_name');
	const topDoctorSpeech = getRowValue(topMatch.row, 'raw_text') || getRowValue(topMatch.row, 'notes');
	if (topDoctor && topDoctorSpeech) {
		return `${topDoctor} said: "${topDoctorSpeech}". Confidence is ${topScore}% from the closest report row.`;
	}

	const topDetails = topMatch.row
		.slice(0, 3)
		.map((entry) => `${entry.key.replaceAll('_', ' ')}: ${entry.value}`)
		.join('; ');

	if (matches.length > 1) {
		const secondScore = Math.round(matches[1].similarity * 100);
		return `Top match confidence is ${topScore}% (${topDetails || topMatch.preview}). Next closest row is ${secondScore}%.`;
	}

	return `Top match confidence is ${topScore}% (${topDetails || topMatch.preview}).`;
}

function buildReportSearchReplyPrompt(queryText: string, matches: ReportRowSearchMatch[]) {
	const evidence = matches
		.slice(0, 5)
		.map((match, index) => {
			const confidence = Math.round(match.similarity * 100);
			const doctor = getRowValue(match.row, 'doctor_name');
			const rawText = getRowValue(match.row, 'raw_text');
			const details = match.row.map((entry) => `${entry.key}: ${entry.value}`).join(' | ');
			return [
				`Match ${index + 1}`,
				`confidence: ${confidence}%`,
				`report: ${match.reportTitle}`,
				`source: ${match.source}`,
				`row: ${match.rowIndex + 1}`,
				doctor ? `doctor_name: ${doctor}` : '',
				rawText ? `raw_text: ${rawText}` : '',
				`fields: ${details}`
			]
				.filter(Boolean)
				.join('\n');
		})
		.join('\n\n');

	return [
		'You are an on-device pediatric report assistant.',
		'Answer the user question using only the retrieved rows.',
		'If doctor_name and raw_text are present, explicitly state "<doctor_name> said ...".',
		'Mention confidence percentages from the evidence.',
		'Use 2-4 short sentences in plain text.',
		'Do not use markdown, bullet points, or JSON.',
		`User question: ${queryText}`,
		`Retrieved evidence:\n${evidence}`
	].join('\n\n');
}

async function cancelCaptureMedia() {
	const state = get(appState);
	if (!state.isCapturing && !activeTranscriptionSession) return;

	try {
		if (activeTranscriptionSession) {
			if (state.isCapturing) {
				await activeTranscriptionSession.stop();
			}
			activeTranscriptionSession = null;
		}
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
				const finalText = activeTranscriptionSession ? await activeTranscriptionSession.stop() : '';
				activeTranscriptionSession = null;
				appState.update((next) => ({
					...next,
					isCapturing: false,
					recordedAudioUrl: '',
					recordedAudioDurationMs: 0,
					transcriptionText: finalText || next.transcriptionText,
					latestCaptureLabel: 'Recorded voice note'
				}));
				showToast('Live transcription stopped.');
			} catch (error) {
				showToast(error instanceof Error ? error.message : 'Could not stop recording.');
			}

			return;
		}

		// If a previous session failed and left a stale handle, drop it without forcing stop.
		if (activeTranscriptionSession && !state.isCapturing) {
			activeTranscriptionSession = null;
		}

		appState.update((next) => ({
			...next,
			inputMode: 'voice',
			recordedAudioUrl: '',
			recordedAudioDurationMs: 0,
			latestCaptureLabel: 'Starting microphone...',
			transcriptionText: ''
		}));

		try {
			activeTranscriptionSession = await startLiveEnglishTranscription(
				(text) => {
					appState.update((current) => ({
						...current,
						transcriptionText: text
					}));
				},
				(active, reason) => {
					const statusLabel = active
						? 'Live transcription in progress'
						: reason === 'starting'
							? 'Starting microphone...'
							: reason === 'retrying'
								? 'Retrying speech service...'
							: reason === 'error'
								? 'Microphone unavailable'
								: 'Voice note ready';

					appState.update((current) => ({
						...current,
						isCapturing: active,
						latestCaptureLabel: statusLabel
					}));

					if (!active && reason === 'error') {
						activeTranscriptionSession = null;
					}
				}
			);
			showToast('Starting live English transcription...');
		} catch (error) {
			activeTranscriptionSession = null;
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
	async saveCapture() {
		const beforeSave = get(appState);
		if (beforeSave.isSavingCapture) return null;

		appState.update((next) => ({ ...next, isSavingCapture: true }));

		try {
			await cancelCaptureMedia();
			const state = get(appState);
			const noteText = state.transcriptionText.trim();
			if (!noteText) {
				showToast('Enter a visit note before saving.');
				return null;
			}

			let embedding: number[] = [];
			try {
				await preloadMiniLmModel();
				embedding = await embedTextForRag(noteText, { allowFallback: true });
			} catch {
				embedding = [];
			}

			const nowIso = new Date().toISOString();
			const nowLabel = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
			const summary = createCaptureSummary(state);

			if (state.inputMode === 'voice') {
				const voiceDecision = await classifyVoiceNoteWithGemma(noteText, state.patientProfile);
				const matchedReportId = resolveMatchedVoiceReportId(state, voiceDecision);
				if (!matchedReportId) {
					showToast('No report section is available to append this note.');
					return null;
				}

				const voiceCategoryMeta = VOICE_REPORT_CATEGORY_META[voiceDecision.category];

				appState.update((next) => {
					const existingReport = next.reports.find((report) => report.id === matchedReportId);
					const reportForList: ReportItem =
						existingReport ??
						({
							id: matchedReportId,
							title: voiceCategoryMeta.title,
							subtitle: '',
							timeLabel: nowLabel,
							icon: voiceCategoryMeta.icon,
							tone: voiceCategoryMeta.tone
						} as ReportItem);

					const updatedReport: ReportItem = {
						...reportForList,
						subtitle: voiceDecision.summary,
						timeLabel: nowLabel
					};

					const sourceTable = voiceCategoryMeta.source;
					const existingCsvTable = next.csvTablesBySource[sourceTable];
					const sourceColumns =
						existingCsvTable?.columns.length ? existingCsvTable.columns : VOICE_CATEGORY_COLUMNS[voiceDecision.category];
					const appendedRow = buildCsvRowFromVoiceDecision({
						decision: voiceDecision,
						noteText,
						timestampIso: nowIso,
						patientId: next.patientProfile.id,
						columns: sourceColumns
					});
					const updatedCsvTable = {
						columns: sourceColumns,
						rows: [...(existingCsvTable?.rows ?? []), appendedRow]
					};

					const existingEntries = next.voiceEntriesByReportId[matchedReportId] ?? [];
					const updatedEntries = [
						...existingEntries,
						{
							at: nowIso,
							category: voiceDecision.category,
							confidence: voiceDecision.confidence,
							note: noteText
						}
					];

					return {
						...next,
						reports: upsertReportAsMostRecent(next.reports, updatedReport),
						reportEmbeddingsById: embedding.length
							? {
									...next.reportEmbeddingsById,
									[matchedReportId]: embedding
							  }
							: next.reportEmbeddingsById,
						voiceEntriesByReportId: {
							...next.voiceEntriesByReportId,
							[matchedReportId]: updatedEntries
						},
						reportDetailsById: {
							...next.reportDetailsById,
							[matchedReportId]: [
								`Source: ${sourceTable}`,
								`Latest note: ${voiceDecision.summary}`,
								`Category: ${voiceDecision.category}`,
								`Category confidence: ${voiceDecision.confidence.toFixed(2)}`,
								`Category reason: ${voiceDecision.reason}`,
								...(embedding.length
									? [
											`Embedding model: MiniLM-L6-v2`,
											`Embedding dimensions: ${embedding.length}`
									  ]
									: [`Embedding: unavailable`])
							]
						},
						reportTableById: {
							...next.reportTableById,
							[matchedReportId]: [
								{ key: 'source', value: sourceTable },
								{ key: 'last_voice_category', value: voiceDecision.category },
								{ key: 'last_voice_summary', value: voiceDecision.summary },
								{ key: 'last_voice_confidence', value: voiceDecision.confidence.toFixed(2) },
								{ key: 'last_voice_saved_at', value: nowIso }
							]
						},
						csvTablesBySource: {
							...next.csvTablesBySource,
							[sourceTable]: updatedCsvTable
						},
						selectedReportId: matchedReportId,
						generatedReport: '',
						reportError: ''
					};
				});

				await persistCurrentStoreSnapshot();
				showToast('Saved and appended to matching report section.');
				return matchedReportId;
			}

			const reportId = `local-${Date.now()}`;
			const newReport: ReportItem = {
				id: reportId,
				title: state.capturedPhotoUrl ? 'Camera symptom capture' : 'Photo symptom note',
				subtitle: summary,
				timeLabel: nowLabel,
				icon: 'photo_camera',
				tone: 'secondary'
			};

			appState.update((next) => ({
				...next,
				reports: [newReport, ...next.reports].slice(0, 6),
				reportEmbeddingsById: embedding.length
					? {
							...next.reportEmbeddingsById,
							[newReport.id]: embedding
					  }
					: next.reportEmbeddingsById,
				reportDetailsById: {
					...next.reportDetailsById,
					[newReport.id]: [
						`Source: local`,
						`Note: ${summary}`,
						...(embedding.length
							? [
									`Embedding model: MiniLM-L6-v2`,
									`Embedding dimensions: ${embedding.length}`
							  ]
							: [`Embedding: unavailable`])
					]
				},
				reportTableById: {
					...next.reportTableById,
					[newReport.id]: [
						{ key: 'source', value: 'local' },
						{ key: 'note', value: summary },
						{ key: 'saved_at', value: nowIso }
					]
				},
				selectedReportId: newReport.id,
				generatedReport: '',
				reportError: ''
			}));
			await persistCurrentStoreSnapshot();
			showToast('Saved to local DB.');
			return reportId;
		} catch (error) {
			showToast(error instanceof Error ? error.message : 'Failed to save to local DB.');
			return null;
		} finally {
			appState.update((next) => ({ ...next, isSavingCapture: false }));
		}
	},
	async addUpdateAndGenerateReport() {
		const savedReportId = await appActions.saveCapture();
		if (!savedReportId) return;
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
	},
	async searchReportRowsWithMiniLm(queryText: string, maxResults = 6): Promise<ReportRowSearchMatch[]> {
		const trimmedQuery = queryText.trim();
		if (!trimmedQuery) return [];

		await preloadMiniLmModel();
		const queryEmbedding = await embedTextWithMiniLm(trimmedQuery);
		if (!queryEmbedding.length) {
			throw new Error('MiniLM could not generate a query embedding.');
		}

		const state = get(appState);
		const searchableRows = buildSearchableReportRows(state);
		if (!searchableRows.length) return [];

		const scored: ReportRowSearchMatch[] = [];
		for (const row of searchableRows) {
			const cacheKey = `${row.id}|${row.text}`;
			let rowEmbedding = reportRowEmbeddingCache.get(cacheKey);
			if (!rowEmbedding) {
				rowEmbedding = await embedTextWithMiniLm(row.text);
				if (rowEmbedding.length) {
					reportRowEmbeddingCache.set(cacheKey, rowEmbedding);
				}
			}
			if (!rowEmbedding?.length) continue;

			const similarity = cosineSimilarity(queryEmbedding, rowEmbedding);
			if (!Number.isFinite(similarity) || similarity <= 0) continue;

			scored.push({
				id: row.id,
				reportId: row.reportId,
				reportTitle: row.reportTitle,
				source: row.source,
				rowIndex: row.rowIndex,
				similarity,
				row: row.row,
				preview: row.text
			});
		}

		return scored.sort((left, right) => right.similarity - left.similarity).slice(0, maxResults);
	},
	async answerReportQueryWithLocalAi(
		queryText: string,
		matches: ReportRowSearchMatch[]
	): Promise<string> {
		const trimmedQuery = queryText.trim();
		if (!trimmedQuery) return '';
		if (!matches.length) return '';

		const fallbackReply = buildReportSearchReplyFallback(trimmedQuery, matches);
		if (!get(edgeAiState).status?.modelLoaded) {
			return fallbackReply;
		}

		try {
			const response = await generateEdgeAiReport({
				inputText: buildReportSearchReplyPrompt(trimmedQuery, matches),
				patientContext: 'Use only retrieved report rows.'
			});
			const cleanedReply = cleanModelReplyText(response.report || '');
			if (!response.ok || !cleanedReply) {
				return fallbackReply;
			}
			return cleanedReply;
		} catch {
			return fallbackReply;
		}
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

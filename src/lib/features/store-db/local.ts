import type { GrowthMetric, NextVisitCard, PatientProfile, ReportItem } from '$lib/features/demo/domain';

export interface PersistedStoreSnapshot {
	patientProfile: PatientProfile;
	nextVisitCard: NextVisitCard;
	reports: ReportItem[];
	growthMetrics: GrowthMetric[];
	reportEmbeddingsById: Record<string, number[]>;
	voiceEntriesByReportId: Record<
		string,
		Array<{ at: string; category: string; confidence: number; note: string }>
	>;
	reportDetailsById: Record<string, string[]>;
	reportTableById: Record<string, Array<{ key: string; value: string }>>;
	csvTablesBySource: Record<string, { columns: string[]; rows: string[][] }>;
	selectedReportId: string | null;
}

const DB_NAME = 'pediatricsai-local-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const SNAPSHOT_KEY = 'store-snapshot-v1';

function canUseIndexedDb() {
	return typeof window !== 'undefined' && typeof indexedDB !== 'undefined';
}

async function openDb() {
	return await new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME);
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

export async function getStoreSnapshotFromDb(): Promise<PersistedStoreSnapshot | null> {
	if (!canUseIndexedDb()) return null;

	const db = await openDb();
	try {
		return await new Promise<PersistedStoreSnapshot | null>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readonly');
			const store = tx.objectStore(STORE_NAME);
			const request = store.get(SNAPSHOT_KEY);
			request.onsuccess = () => resolve((request.result as PersistedStoreSnapshot | undefined) ?? null);
			request.onerror = () => reject(request.error);
		});
	} finally {
		db.close();
	}
}

export async function saveStoreSnapshotToDb(snapshot: PersistedStoreSnapshot) {
	if (!canUseIndexedDb()) return;

	const db = await openDb();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readwrite');
			const store = tx.objectStore(STORE_NAME);
			store.put(snapshot, SNAPSHOT_KEY);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

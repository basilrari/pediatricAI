import type { RagDocument, RagRetrievalMatch, RagRetrievalResult, RagSourceTable } from './types';

const SOURCE_CAPS: Record<RagSourceTable, number> = {
	child_profile: 1,
	clinical_status: 1,
	biometrics: 2,
	prescriptions: 2,
	symptom_timeline: 3,
	transcriptions: 2
};

export function inferChildIdFromDocuments(options: {
	documents: RagDocument[];
	patientName: string;
}) {
	const { documents, patientName } = options;
	const lowerName = patientName.trim().toLowerCase();
	if (!lowerName) return undefined;

	const profileDocs = documents.filter((doc) => doc.sourceTable === 'child_profile');
	const direct = profileDocs.find((doc) =>
		String(doc.metadata.full_name ?? '').toLowerCase().includes(lowerName)
	);
	if (direct) return direct.childId;

	const firstName = lowerName.split(/\s+/)[0];
	const byFirstName = profileDocs.find((doc) =>
		String(doc.metadata.full_name ?? '').toLowerCase().includes(firstName)
	);
	return byFirstName?.childId;
}

export function retrieveTopMatches(options: {
	documents: RagDocument[];
	queryEmbedding: number[];
	childId?: string;
	maxGlobal?: number;
}): RagRetrievalResult {
	const { documents, queryEmbedding, childId } = options;
	const maxGlobal = options.maxGlobal ?? 8;

	const scoped = childId ? documents.filter((doc) => doc.childId === childId) : documents;
	const scored = scoped
		.filter((doc) => Array.isArray(doc.embedding) && doc.embedding.length > 0)
		.map((doc) => scoreDocument(doc, queryEmbedding))
		.filter((match) => Number.isFinite(match.similarity))
		.sort((left, right) => right.score - left.score);

	const perSourceSelected: RagRetrievalMatch[] = [];
	const sourceCount: Record<RagSourceTable, number> = {
		child_profile: 0,
		biometrics: 0,
		prescriptions: 0,
		symptom_timeline: 0,
		clinical_status: 0,
		transcriptions: 0
	};

	for (const candidate of scored) {
		const source = candidate.document.sourceTable;
		if (sourceCount[source] >= SOURCE_CAPS[source]) continue;
		perSourceSelected.push(candidate);
		sourceCount[source] += 1;
		if (perSourceSelected.length >= maxGlobal) break;
	}

	return {
		matches: perSourceSelected,
		usedChildId: childId
	};
}

function scoreDocument(document: RagDocument, queryEmbedding: number[]): RagRetrievalMatch {
	const similarity = cosineSimilarity(queryEmbedding, document.embedding ?? []);
	const recencyBoost = computeRecencyBoost(document.timestamp);
	const severityBoost =
		document.sourceTable === 'symptom_timeline'
			? (Number(document.metadata.severity_score ?? 0) || 0) * 0.01
			: 0;

	return {
		document,
		similarity,
		score: similarity + recencyBoost + severityBoost
	};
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

function computeRecencyBoost(timestamp: string) {
	const epochMs = Date.parse(timestamp);
	if (!Number.isFinite(epochMs)) return 0;

	const daysOld = Math.max(0, (Date.now() - epochMs) / (1000 * 60 * 60 * 24));
	if (daysOld <= 3) return 0.08;
	if (daysOld <= 14) return 0.04;
	if (daysOld <= 30) return 0.02;
	return 0;
}

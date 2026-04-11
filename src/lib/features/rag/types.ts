export type RagSourceTable =
	| 'child_profile'
	| 'biometrics'
	| 'prescriptions'
	| 'symptom_timeline'
	| 'clinical_status'
	| 'transcriptions';

export interface RagDocument {
	id: string;
	sourceTable: RagSourceTable;
	childId: string;
	timestamp: string;
	text: string;
	metadata: Record<string, string | number | boolean | null>;
	embedding?: number[];
}

export interface RagRetrievalMatch {
	document: RagDocument;
	similarity: number;
	score: number;
}

export interface RagRetrievalResult {
	matches: RagRetrievalMatch[];
	usedChildId?: string;
}

export interface RagContextBundle {
	patientSummary: string;
	retrievedLines: string[];
	retrievedMatches: RagRetrievalMatch[];
}

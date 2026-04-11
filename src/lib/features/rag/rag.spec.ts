import { describe, expect, it } from 'vitest';

import { loadRagDocumentsFromCsv } from './csv-ingest';
import { buildRagContextBundle } from './prompt-context';
import { inferChildIdFromDocuments, retrieveTopMatches } from './retrieval';
import type { RagDocument } from './types';

describe('RAG csv ingest', () => {
	it('loads normalized documents from all csv files', () => {
		const docs = loadRagDocumentsFromCsv();
		expect(docs.length).toBeGreaterThan(0);
		expect(docs.some((doc) => doc.sourceTable === 'child_profile')).toBe(true);
		expect(docs.some((doc) => doc.sourceTable === 'symptom_timeline')).toBe(true);
		expect(docs.some((doc) => Array.isArray(doc.embedding) && doc.embedding.length > 0)).toBe(true);
	});
});

describe('RAG retrieval', () => {
	it('infers child id from profile name and returns matches', () => {
		const docs = loadRagDocumentsFromCsv();
		const childId = inferChildIdFromDocuments({ documents: docs, patientName: 'Leo' });
		expect(childId).toBeTruthy();

		const queryVector = docs.find((doc) => doc.embedding?.length)?.embedding ?? [];
		const result = retrieveTopMatches({
			documents: docs,
			queryEmbedding: queryVector,
			childId
		});

		expect(result.matches.length).toBeGreaterThan(0);
		expect(result.matches.every((match) => match.document.childId === childId)).toBe(true);
	});

	it('builds a prompt context bundle from matches', () => {
		const sample: RagDocument = {
			id: 'd1',
			sourceTable: 'symptom_timeline',
			childId: 'c1',
			timestamp: '2026-01-01T00:00:00.000Z',
			text: 'Mild cough after daycare.',
			metadata: {},
			embedding: [1, 0]
		};

		const bundle = buildRagContextBundle([
			{
				document: sample,
				similarity: 0.8,
				score: 0.82
			}
		]);

		expect(bundle.patientSummary).toContain('Symptom timeline');
		expect(bundle.retrievedLines[0]).toContain('Mild cough');
	});
});

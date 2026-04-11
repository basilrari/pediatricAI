import type { RagContextBundle, RagRetrievalMatch, RagSourceTable } from './types';

const SOURCE_LABEL: Record<RagSourceTable, string> = {
	child_profile: 'Child profile',
	biometrics: 'Biometrics',
	prescriptions: 'Prescriptions',
	symptom_timeline: 'Symptom timeline',
	clinical_status: 'Clinical status',
	transcriptions: 'Clinical transcriptions'
};

export function buildRagContextBundle(matches: RagRetrievalMatch[]): RagContextBundle {
	const grouped = groupBySource(matches);

	const lines: string[] = [];
	const pushGroup = (source: RagSourceTable) => {
		const sourceMatches = grouped[source];
		if (!sourceMatches.length) return;
		lines.push(`${SOURCE_LABEL[source]}:`);
		sourceMatches.forEach((match, index) => {
			const scoreTag = `score=${match.score.toFixed(3)}`;
			lines.push(`- ${index + 1}. ${match.document.text} (${scoreTag})`);
		});
		lines.push('');
	};

	pushGroup('child_profile');
	pushGroup('clinical_status');
	pushGroup('biometrics');
	pushGroup('prescriptions');
	pushGroup('symptom_timeline');
	pushGroup('transcriptions');

	const patientSummary = lines.join('\n').trim();
	const retrievedLines = matches.map(
		(match) =>
			`${SOURCE_LABEL[match.document.sourceTable]} • ${match.document.timestamp} • ${match.document.text}`
	);

	return {
		patientSummary,
		retrievedLines,
		retrievedMatches: matches
	};
}

function groupBySource(matches: RagRetrievalMatch[]) {
	const grouped: Record<RagSourceTable, RagRetrievalMatch[]> = {
		child_profile: [],
		biometrics: [],
		prescriptions: [],
		symptom_timeline: [],
		clinical_status: [],
		transcriptions: []
	};

	for (const match of matches) {
		grouped[match.document.sourceTable].push(match);
	}

	return grouped;
}

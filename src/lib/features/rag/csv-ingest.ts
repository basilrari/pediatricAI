import type { RagDocument, RagSourceTable } from './types';

import biometricsCsvRaw from '../../../../hsil_biometrics_rows.csv?raw';
import childProfileCsvRaw from '../../../../hsil_child_profile_rows.csv?raw';
import clinicalStatusCsvRaw from '../../../../hsil_clinical_status_rows.csv?raw';
import prescriptionsCsvRaw from '../../../../hsil_prescriptions_rows.csv?raw';
import symptomTimelineCsvRaw from '../../../../hsil_symptom_timeline_rows.csv?raw';
import transcriptionsCsvRaw from '../../../../hsil_transcriptions_rows.csv?raw';

interface CsvTableConfig {
	sourceTable: RagSourceTable;
	csvRaw: string;
	idField: string;
	childIdField: string;
	timestampField: string;
	textBuilder: (row: Record<string, string>) => string;
}

export interface CsvRawTable {
	sourceTable: RagSourceTable;
	columns: string[];
	rows: string[][];
}

const CSV_CONFIGS: CsvTableConfig[] = [
	{
		sourceTable: 'child_profile',
		csvRaw: childProfileCsvRaw,
		idField: 'child_id',
		childIdField: 'child_id',
		timestampField: 'created_at',
		textBuilder: (row) =>
			[
				`Child profile: ${row.full_name}.`,
				`DOB: ${row.dob}.`,
				`Blood group: ${row.blood_group}.`
			].join(' ')
	},
	{
		sourceTable: 'biometrics',
		csvRaw: biometricsCsvRaw,
		idField: 'biometric_id',
		childIdField: 'child_id',
		timestampField: 'recorded_at',
		textBuilder: (row) =>
			[
				`Biometrics update.`,
				`Height ${row.height_cm} cm,`,
				`Weight ${row.weight_kg} kg,`,
				`Head circumference ${row.head_circumference_cm} cm.`
			].join(' ')
	},
	{
		sourceTable: 'prescriptions',
		csvRaw: prescriptionsCsvRaw,
		idField: 'prescription_id',
		childIdField: 'child_id',
		timestampField: 'issued_at',
		textBuilder: (row) =>
			[
				`Prescription: ${row.med_name}.`,
				`Dosage/frequency: ${row.dosage_frequency}.`,
				row.start_date ? `Start: ${row.start_date}.` : '',
				row.end_date ? `End: ${row.end_date}.` : '',
				row.notes ? `Notes: ${row.notes}.` : ''
			]
				.filter(Boolean)
				.join(' ')
	},
	{
		sourceTable: 'symptom_timeline',
		csvRaw: symptomTimelineCsvRaw,
		idField: 'event_id',
		childIdField: 'child_id',
		timestampField: 'observed_at',
		textBuilder: (row) =>
			[
				`Symptom event: ${row.symptom_description}.`,
				`Severity score ${row.severity_score}.`,
				`Emergency: ${row.is_emergency}.`
			].join(' ')
	},
	{
		sourceTable: 'clinical_status',
		csvRaw: clinicalStatusCsvRaw,
		idField: 'entry_id',
		childIdField: 'child_id',
		timestampField: 'recorded_at',
		textBuilder: (row) =>
			[
				`Clinical status.`,
				row.allergies ? `Allergies: ${row.allergies}.` : '',
				row.special_needs_status ? `Special needs: ${row.special_needs_status}.` : '',
				row.developmental_milestones_achieved
					? `Milestones: ${row.developmental_milestones_achieved}.`
					: '',
				row.source_type ? `Source: ${row.source_type}.` : ''
			]
				.filter(Boolean)
				.join(' ')
	},
	{
		sourceTable: 'transcriptions',
		csvRaw: transcriptionsCsvRaw,
		idField: 'transcript_id',
		childIdField: 'child_id',
		timestampField: 'created_at',
		textBuilder: (row) =>
			[
				row.doctor_name ? `Clinician note by ${row.doctor_name}.` : 'Clinician note.',
				row.raw_text
			].join(' ')
	}
];

export function loadRagDocumentsFromCsv(): RagDocument[] {
	return CSV_CONFIGS.flatMap((config) => {
		const rows = parseCsvRows(config.csvRaw);
		return rows
			.map((row) => createRagDocument(config, row))
			.filter((doc): doc is RagDocument => Boolean(doc));
	});
}

export function loadCsvTablesFromCsv(): CsvRawTable[] {
	return CSV_CONFIGS.map((config) => {
		const normalized = config.csvRaw.replace(/\r\n/g, '\n').trim();
		if (!normalized) {
			return { sourceTable: config.sourceTable, columns: [], rows: [] };
		}

		const matrix = parseCsvMatrix(normalized);
		if (!matrix.length) {
			return { sourceTable: config.sourceTable, columns: [], rows: [] };
		}

		const [columns, ...rows] = matrix;
		return { sourceTable: config.sourceTable, columns, rows };
	});
}

function createRagDocument(config: CsvTableConfig, row: Record<string, string>): RagDocument | null {
	const id = row[config.idField]?.trim();
	const childId = row[config.childIdField]?.trim();
	const timestamp = row[config.timestampField]?.trim();

	if (!id || !childId || !timestamp) return null;

	const metadata: Record<string, string | number | boolean | null> = {};
	for (const [key, value] of Object.entries(row)) {
		if (key === 'embedding') continue;
		metadata[key] = coerceCsvValue(value);
	}

	const text = config.textBuilder(row).replace(/\s+/g, ' ').trim();
	const embedding = parseEmbedding(row.embedding);

	return {
		id,
		sourceTable: config.sourceTable,
		childId,
		timestamp,
		text,
		metadata,
		embedding
	};
}

function coerceCsvValue(value: string): string | number | boolean | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (trimmed === 'true') return true;
	if (trimmed === 'false') return false;
	const numeric = Number(trimmed);
	if (Number.isFinite(numeric) && /^-?\d+(\.\d+)?$/.test(trimmed)) return numeric;
	return trimmed;
}

function parseEmbedding(value?: string): number[] | undefined {
	if (!value) return undefined;
	const trimmed = value.trim();
	if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return undefined;

	try {
		const parsed = JSON.parse(trimmed);
		if (!Array.isArray(parsed)) return undefined;
		const asNumbers = parsed.map((entry) => Number(entry)).filter((entry) => Number.isFinite(entry));
		return asNumbers.length ? asNumbers : undefined;
	} catch {
		return undefined;
	}
}

function parseCsvRows(csvRaw: string): Array<Record<string, string>> {
	const normalized = csvRaw.replace(/\r\n/g, '\n').trim();
	if (!normalized) return [];

	const matrix = parseCsvMatrix(normalized);
	if (matrix.length <= 1) return [];
	const [header, ...rows] = matrix;

	return rows.map((cells) => {
		const row: Record<string, string> = {};
		header.forEach((key, index) => {
			row[key] = cells[index] ?? '';
		});
		return row;
	});
}

function parseCsvMatrix(input: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let value = '';
	let inQuotes = false;

	for (let index = 0; index < input.length; index += 1) {
		const char = input[index];
		const nextChar = input[index + 1];

		if (char === '"') {
			if (inQuotes && nextChar === '"') {
				value += '"';
				index += 1;
			} else {
				inQuotes = !inQuotes;
			}
			continue;
		}

		if (char === ',' && !inQuotes) {
			row.push(value);
			value = '';
			continue;
		}

		if (char === '\n' && !inQuotes) {
			row.push(value);
			rows.push(row);
			row = [];
			value = '';
			continue;
		}

		value += char;
	}

	row.push(value);
	rows.push(row);

	return rows.map((cells) => cells.map((cell) => cell.trim()));
}

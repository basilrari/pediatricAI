import { pipeline } from '@xenova/transformers';

type FeatureExtractor = Awaited<ReturnType<typeof pipeline>>;

let extractorPromise: Promise<FeatureExtractor> | null = null;

async function loadExtractor() {
	if (!extractorPromise) {
		extractorPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
	}
	return extractorPromise;
}

export async function preloadMiniLmModel() {
	await loadExtractor();
}

export async function embedTextWithMiniLm(inputText: string): Promise<number[]> {
	const text = inputText.trim();
	if (!text) return [];

	const extractor = await loadExtractor();
	const output = await (extractor as (input: string, options: { pooling: 'mean' }) => Promise<unknown>)(
		text,
		{
		pooling: 'mean'
		}
	);

	const data = (output as { data?: Float32Array }).data;
	if (!data) return [];
	return normalizeVector(Array.from(data, (value) => Number(value)));
}

function normalizeVector(values: number[]) {
	const magnitude = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
	if (!magnitude) return values;
	return values.map((value) => value / magnitude);
}

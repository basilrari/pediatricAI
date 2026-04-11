import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

import type { RagDocument } from './types';

const CACHE_FILE = 'rag/embeddings-cache-v1.json';
const CACHE_KEY = 'pediatricai.rag.embeddings.v1';

interface CacheShape {
	version: 1;
	entries: Record<string, number[]>;
}

const EMPTY_CACHE: CacheShape = {
	version: 1,
	entries: {}
};

export async function hydrateDocumentsWithEmbeddings(
	documents: RagDocument[],
	provider: (inputText: string) => Promise<number[]>
) {
	const cache = await readEmbeddingCache();
	let changed = false;

	const hydrated: RagDocument[] = [];

	for (const document of documents) {
		const cacheKey = buildEmbeddingKey(document);
		const existing = document.embedding ?? cache.entries[cacheKey];

		if (existing && existing.length) {
			cache.entries[cacheKey] = existing;
			hydrated.push({ ...document, embedding: existing });
			continue;
		}

		const generated = await provider(document.text);
		if (generated.length) {
			cache.entries[cacheKey] = generated;
			hydrated.push({ ...document, embedding: generated });
			changed = true;
			continue;
		}

		hydrated.push(document);
	}

	if (changed) {
		await writeEmbeddingCache(cache);
	}

	return hydrated;
}

function buildEmbeddingKey(document: RagDocument) {
	const canonical = [
		document.sourceTable,
		document.id,
		document.childId,
		document.timestamp,
		document.text
	].join('|');

	return fnv1aHash(canonical);
}

function fnv1aHash(input: string) {
	let hash = 2166136261;
	for (let index = 0; index < input.length; index += 1) {
		hash ^= input.charCodeAt(index);
		hash = Math.imul(hash, 16777619);
	}
	return (hash >>> 0).toString(16);
}

async function readEmbeddingCache(): Promise<CacheShape> {
	if (Capacitor.isNativePlatform()) {
		try {
			const read = await Filesystem.readFile({
				path: CACHE_FILE,
				directory: Directory.Data
			});
			const raw = typeof read.data === 'string' ? read.data : await read.data.text();
			return parseCache(raw);
		} catch {
			return { ...EMPTY_CACHE, entries: {} };
		}
	}

	try {
		const raw = window.localStorage.getItem(CACHE_KEY);
		return raw ? parseCache(raw) : { ...EMPTY_CACHE, entries: {} };
	} catch {
		return { ...EMPTY_CACHE, entries: {} };
	}
}

async function writeEmbeddingCache(cache: CacheShape) {
	const serialized = JSON.stringify(cache);

	if (Capacitor.isNativePlatform()) {
		try {
			await Filesystem.mkdir({
				path: 'rag',
				directory: Directory.Data,
				recursive: true
			});
		} catch {
			// no-op
		}

		await Filesystem.writeFile({
			path: CACHE_FILE,
			data: serialized,
			directory: Directory.Data
		});
		return;
	}

	window.localStorage.setItem(CACHE_KEY, serialized);
}

function parseCache(raw: string): CacheShape {
	try {
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== 'object') return { ...EMPTY_CACHE, entries: {} };
		if (!parsed.entries || typeof parsed.entries !== 'object') {
			return { ...EMPTY_CACHE, entries: {} };
		}
		return {
			version: 1,
			entries: parsed.entries as Record<string, number[]>
		};
	} catch {
		return { ...EMPTY_CACHE, entries: {} };
	}
}

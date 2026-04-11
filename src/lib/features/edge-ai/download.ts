import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { FileTransfer } from '@capacitor/file-transfer';

import {
	GEMMA_ANDROID_MODEL_FILE,
	GEMMA_MODEL_REPOSITORY,
	GEMMA_MODEL_REVISION,
	GEMMA_WEB_MODEL_FILE
} from './model-config';

export interface ModelDownloadProgress {
	bytes: number;
	contentLength: number;
	progress: number;
}

export interface DownloadedModelDescriptor {
	localPath: string;
	filename: string;
	bytes: number;
}

const MODEL_DIRECTORY = 'models';
const webModelCache = new Map<string, DownloadedModelDescriptor>();
const APPROXIMATE_MODEL_BYTES: Record<string, number> = {
	[GEMMA_ANDROID_MODEL_FILE]: 2_583_000_000,
	[GEMMA_WEB_MODEL_FILE]: 2_004_000_000
};
const COMPLETION_RATIO_THRESHOLD = 0.95;

function getModelFilename() {
	return Capacitor.isNativePlatform() ? GEMMA_ANDROID_MODEL_FILE : GEMMA_WEB_MODEL_FILE;
}

function getDownloadUrl(filename: string) {
	const revision = import.meta.env.VITE_HF_MODEL_REVISION || GEMMA_MODEL_REVISION;

	return `https://huggingface.co/${GEMMA_MODEL_REPOSITORY}/resolve/${revision}/${filename}?download=1`;
}

function getAuthHeaders() {
	const token = import.meta.env.VITE_HF_TOKEN;

	return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function isLikelyComplete(filename: string, bytes: number) {
	const expected = APPROXIMATE_MODEL_BYTES[filename];
	if (!expected || expected <= 0) return bytes > 0;

	return bytes >= expected * COMPLETION_RATIO_THRESHOLD;
}

async function removePathIfPresent(path: string) {
	try {
		await Filesystem.deleteFile({
			directory: Directory.Data,
			path
		});
	} catch {
		// Ignore when file is absent or not a file.
	}

	try {
		await Filesystem.rmdir({
			directory: Directory.Data,
			path,
			recursive: true
		});
	} catch {
		// Ignore when directory is absent or not a directory.
	}
}

export async function getExistingDownloadedModel(): Promise<DownloadedModelDescriptor | null> {
	const filename = getModelFilename();

	if (!Capacitor.isNativePlatform()) {
		const cached = webModelCache.get(filename) ?? null;
		if (!cached) return null;

		return isLikelyComplete(filename, cached.bytes) ? cached : null;
	}

	try {
		const stat = await Filesystem.stat({
			directory: Directory.Data,
			path: `${MODEL_DIRECTORY}/${filename}`
		});
		const fileInfo = await Filesystem.getUri({
			directory: Directory.Data,
			path: `${MODEL_DIRECTORY}/${filename}`
		});

		const descriptor = {
			localPath: fileInfo.uri,
			filename,
			bytes: stat.size ?? 0
		};

		return isLikelyComplete(filename, descriptor.bytes) ? descriptor : null;
	} catch {
		return null;
	}
}

export async function downloadGemmaModel(
	onProgress: (progress: ModelDownloadProgress) => void
): Promise<DownloadedModelDescriptor> {
	const filename = getModelFilename();
	const url = getDownloadUrl(filename);
	const headers = getAuthHeaders();
	const expectedBytes = APPROXIMATE_MODEL_BYTES[filename] ?? 0;

	if (Capacitor.isNativePlatform()) {
		try {
			await Filesystem.mkdir({
				directory: Directory.Data,
				path: MODEL_DIRECTORY,
				recursive: true
			});
		} catch {
			// Some platforms still throw "already exists" despite recursive=true.
		}

		const finalRelativePath = `${MODEL_DIRECTORY}/${filename}`;
		const tempRelativePath = `${MODEL_DIRECTORY}/.${filename}.part`;

		// Always restart from scratch to avoid partial-file resume issues.
		await removePathIfPresent(finalRelativePath);
		await removePathIfPresent(tempRelativePath);

		const fileInfo = await Filesystem.getUri({
			directory: Directory.Data,
			path: tempRelativePath
		});

		let maxObservedBytes = 0;
		const listener = await FileTransfer.addListener('progress', (event) => {
			if (event.type !== 'download') return;

			const totalBytes =
				event.lengthComputable && event.contentLength > 0 ? event.contentLength : expectedBytes;
			maxObservedBytes = Math.max(maxObservedBytes, event.bytes);

			const rawProgress = totalBytes > 0 ? (maxObservedBytes / totalBytes) * 100 : 0;
			const progress =
				maxObservedBytes > 0 ? Math.max(0.1, Math.min(99.9, Number(rawProgress.toFixed(1)))) : 0;

			onProgress({
				bytes: maxObservedBytes,
				contentLength: totalBytes,
				progress
			});
		});

		try {
			await FileTransfer.downloadFile({
				url,
				path: fileInfo.uri,
				progress: true,
				headers,
				readTimeout: 1_800_000,
				connectTimeout: 60_000
			});

			await removePathIfPresent(finalRelativePath);
			await Filesystem.rename({
				directory: Directory.Data,
				from: tempRelativePath,
				to: finalRelativePath
			});

			const stat = await Filesystem.stat({
				directory: Directory.Data,
				path: finalRelativePath
			});
			const finalFileInfo = await Filesystem.getUri({
				directory: Directory.Data,
				path: finalRelativePath
			});

			onProgress({
				bytes: stat.size ?? 0,
				contentLength: stat.size ?? 0,
				progress: 100
			});

			return {
				localPath: finalFileInfo.uri,
				filename,
				bytes: stat.size ?? 0
			};
		} catch (error) {
			await removePathIfPresent(tempRelativePath);
			throw error;
		} finally {
			await listener.remove();
		}
	}

	const response = await fetch(url, { headers });

	if (!response.ok || !response.body) {
		throw new Error(`Model download failed: ${response.status} ${response.statusText}`);
	}

	const contentLength = Number(response.headers.get('content-length') ?? '0');
	const totalBytes = contentLength > 0 ? contentLength : expectedBytes;
	const reader = response.body.getReader();
	const chunks: ArrayBuffer[] = [];
	let bytes = 0;

	while (true) {
		const { value, done } = await reader.read();
		if (done) break;
		if (!value) continue;

		chunks.push(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
		bytes += value.byteLength;
		const rawProgress = totalBytes > 0 ? (bytes / totalBytes) * 100 : 0;
		onProgress({
			bytes,
			contentLength: totalBytes,
			progress: bytes > 0 ? Math.max(0.1, Math.min(99.9, Number(rawProgress.toFixed(1)))) : 0
		});
	}

	const blob = new Blob(chunks, { type: 'application/octet-stream' });
	const localPath = URL.createObjectURL(blob);
	const descriptor = { localPath, filename, bytes };
	webModelCache.set(filename, descriptor);

	onProgress({
		bytes,
		contentLength: totalBytes || bytes,
		progress: 100
	});

	return descriptor;
}

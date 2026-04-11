import { createWriteStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const MODEL_REPOSITORY = 'litert-community/gemma-4-E2B-it-litert-lm';
const MODEL_REVISION = process.env.HF_MODEL_REVISION || 'main';
const HF_TOKEN = process.env.HF_TOKEN;

const targets = {
	android: {
		filename: 'gemma-4-E2B-it.litertlm',
		destinationDirectory: path.resolve('android/app/src/main/assets/models')
	},
	web: {
		filename: 'gemma-4-E2B-it-web.task',
		destinationDirectory: path.resolve('static/models')
	}
};

function getHeaders() {
	return HF_TOKEN ? { Authorization: `Bearer ${HF_TOKEN}` } : {};
}

function formatBytes(bytes) {
	if (!Number.isFinite(bytes) || bytes <= 0) return 'unknown size';

	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let value = bytes;
	let unitIndex = 0;

	while (value >= 1024 && unitIndex < units.length - 1) {
		value /= 1024;
		unitIndex += 1;
	}

	return `${value.toFixed(unitIndex === 0 ? 0 : 2)} ${units[unitIndex]}`;
}

async function fetchModelMetadata() {
	const response = await fetch(`https://huggingface.co/api/models/${MODEL_REPOSITORY}`, {
		headers: getHeaders()
	});

	if (!response.ok) {
		throw new Error(`Failed to fetch model metadata: ${response.status} ${response.statusText}`);
	}

	return response.json();
}

function resolveContentLength(response, metadata, filename) {
	const headerValue = response.headers.get('content-length');

	if (headerValue) {
		return Number(headerValue);
	}

	const sibling = metadata.siblings?.find((entry) => entry.rfilename === filename);
	return sibling?.size ?? null;
}

async function downloadTarget(targetName, dryRun = false) {
	const target = targets[targetName];

	if (!target) {
		throw new Error(`Unknown target "${targetName}". Use android or web.`);
	}

	const metadata = await fetchModelMetadata();
	const availableFiles = metadata.siblings?.map((entry) => entry.rfilename) ?? [];

	if (!availableFiles.includes(target.filename)) {
		throw new Error(`Model file "${target.filename}" was not found in ${MODEL_REPOSITORY}.`);
	}

	const downloadUrl = new URL(
		`https://huggingface.co/${MODEL_REPOSITORY}/resolve/${MODEL_REVISION}/${target.filename}`
	);
	downloadUrl.searchParams.set('download', '1');

	if (dryRun) {
		console.log(`Repository: ${MODEL_REPOSITORY}`);
		console.log(`Revision: ${MODEL_REVISION}`);
		console.log(`Target: ${targetName}`);
		console.log(`File: ${target.filename}`);
		console.log(`Destination: ${target.destinationDirectory}`);
		console.log(`Token configured: ${HF_TOKEN ? 'yes' : 'no'}`);
		return;
	}

	await fs.mkdir(target.destinationDirectory, { recursive: true });

	const destinationPath = path.join(target.destinationDirectory, target.filename);
	const tempPath = `${destinationPath}.partial`;

	const response = await fetch(downloadUrl, {
		headers: getHeaders(),
		redirect: 'follow'
	});

	if (!response.ok || !response.body) {
		throw new Error(`Download failed: ${response.status} ${response.statusText}`);
	}

	const size = resolveContentLength(response, metadata, target.filename);
	console.log(`Downloading ${target.filename} (${formatBytes(size)})...`);

	try {
		await pipeline(Readable.fromWeb(response.body), createWriteStream(tempPath));
		await fs.rename(tempPath, destinationPath);
		console.log(`Saved to ${destinationPath}`);
	} catch (error) {
		await fs.rm(tempPath, { force: true });
		throw error;
	}
}

const targetName = process.argv[2] ?? 'android';
const dryRun = process.argv.includes('--dry-run');

downloadTarget(targetName, dryRun).catch((error) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});

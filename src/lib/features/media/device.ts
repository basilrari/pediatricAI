import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Directory } from '@capacitor/filesystem';
import { VoiceRecorder } from 'capacitor-voice-recorder';

export interface VoiceCaptureResult {
	audioUrl: string;
	mimeType: string;
	durationMs: number;
	path?: string;
}

export interface CameraCaptureResult {
	previewUrl: string;
	path?: string;
	format: string;
}

export interface PickedFileResult {
	id: string;
	name: string;
	size: number;
	type: string;
	url: string;
	file: File;
}

function base64ToBlob(base64: string, mimeType: string) {
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);

	for (let i = 0; i < binary.length; i += 1) {
		bytes[i] = binary.charCodeAt(i);
	}

	return new Blob([bytes], { type: mimeType });
}

function parseBase64Payload(raw: string, fallbackMimeType: string) {
	const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.+)$/);
	if (dataUrlMatch) {
		return {
			mimeType: dataUrlMatch[1] || fallbackMimeType,
			base64: dataUrlMatch[2] || ''
		};
	}

	return {
		mimeType: fallbackMimeType,
		base64: raw
	};
}

function inferMimeTypeFromPath(path: string, fallbackMimeType: string) {
	const extension = path.split('.').pop()?.toLowerCase() ?? '';
	const extensionToMime: Record<string, string> = {
		m4a: 'audio/mp4',
		aac: 'audio/aac',
		mp3: 'audio/mpeg',
		wav: 'audio/wav',
		ogg: 'audio/ogg',
		opus: 'audio/ogg',
		webm: 'audio/webm',
		amr: 'audio/amr',
		'3gp': 'audio/3gpp'
	};
	return extensionToMime[extension] ?? fallbackMimeType;
}

async function readDurationFromAudioUrl(audioUrl: string) {
	if (typeof document === 'undefined') return 0;

	const audio = document.createElement('audio');
	audio.preload = 'metadata';
	audio.src = audioUrl;

	return await new Promise<number>((resolve) => {
		let done = false;
		const finish = (value: number) => {
			if (done) return;
			done = true;
			audio.removeAttribute('src');
			audio.load();
			resolve(value);
		};

		audio.onloadedmetadata = () => {
			const seconds = Number(audio.duration);
			finish(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : 0);
		};
		audio.onerror = () => finish(0);
		setTimeout(() => finish(0), 2000);
	});
}

async function resolveDurationMs(pluginDurationValue: number | string | undefined, audioUrl: string) {
	const pluginDuration = Number(pluginDurationValue);
	const metadataDuration = await readDurationFromAudioUrl(audioUrl);

	if (Number.isFinite(pluginDuration) && pluginDuration > 0) {
		// Some runtimes report tiny non-ms values; prefer metadata when it looks more credible.
		if (pluginDuration < 1000 && metadataDuration > 1000) return metadataDuration;
		return Math.round(pluginDuration);
	}

	return metadataDuration;
}

export async function ensureMicrophoneReady() {
	const availability = await VoiceRecorder.canDeviceVoiceRecord();

	if (!availability.value) {
		throw new Error('This device cannot record audio.');
	}

	const permission = await VoiceRecorder.requestAudioRecordingPermission();

	if (!permission.value) {
		throw new Error('Microphone permission was denied.');
	}
}

export async function startVoiceCapture() {
	await ensureMicrophoneReady();
	await VoiceRecorder.startRecording({
		directory: Directory.Data,
		subDirectory: 'recordings'
	});
}

export async function stopVoiceCapture(): Promise<VoiceCaptureResult> {
	const recording = await VoiceRecorder.stopRecording();
	const { mimeType, msDuration, recordDataBase64, path } = recording.value;
	const fallbackMimeType = mimeType || 'audio/aac';

	if (recordDataBase64) {
		const payload = parseBase64Payload(recordDataBase64, fallbackMimeType);
		const blob = base64ToBlob(payload.base64, payload.mimeType);
		const audioUrl = URL.createObjectURL(blob);
		const durationMs = await resolveDurationMs(msDuration, audioUrl);

		return {
			audioUrl,
			mimeType: payload.mimeType,
			durationMs,
			path
		};
	}

	if (path) {
		const playbackUrl = Capacitor.isNativePlatform() ? Capacitor.convertFileSrc(path) : path;
		const resolvedMimeType = inferMimeTypeFromPath(path, fallbackMimeType);
		const durationMs = await resolveDurationMs(msDuration, playbackUrl);
		return {
			audioUrl: playbackUrl,
			mimeType: resolvedMimeType,
			durationMs,
			path
		};
	}

	throw new Error('No audio recording data was returned.');
}

export async function captureCameraPhoto(): Promise<CameraCaptureResult> {
	const photo = await Camera.getPhoto({
		resultType: CameraResultType.Uri,
		source: CameraSource.Camera,
		quality: 80,
		width: 1600,
		correctOrientation: true,
		saveToGallery: false,
		webUseInput: true
	});

	if (!photo.webPath && !photo.path) {
		throw new Error('No photo was returned from the camera.');
	}

	return {
		previewUrl: photo.webPath ?? photo.path ?? '',
		path: photo.path,
		format: photo.format
	};
}

export function pickFilesFromInput(input: HTMLInputElement): Promise<PickedFileResult[]> {
	return new Promise((resolve) => {
		input.onchange = () => {
			const files = Array.from(input.files ?? []).map((file) => ({
				id: `${file.name}-${file.lastModified}`,
				name: file.name,
				size: file.size,
				type: file.type,
				url: URL.createObjectURL(file),
				file
			}));

			resolve(files);
		};

		input.value = '';
		input.click();
	});
}

export async function sharePassportSummary(options: {
	title: string;
	text: string;
	url?: string;
	files?: string[];
}) {
	const capability = await Share.canShare();

	if (!capability.value) {
		throw new Error('Sharing is not available on this device.');
	}

	await Share.share({
		title: options.title,
		text: options.text,
		url: options.url,
		files: options.files,
		dialogTitle: 'Share Pediatric Summary'
	});
}

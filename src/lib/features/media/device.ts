import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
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

	if (recordDataBase64) {
		const blob = base64ToBlob(recordDataBase64, mimeType);

		return {
			audioUrl: URL.createObjectURL(blob),
			mimeType,
			durationMs: msDuration,
			path
		};
	}

	if (path) {
		return {
			audioUrl: path,
			mimeType,
			durationMs: msDuration,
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

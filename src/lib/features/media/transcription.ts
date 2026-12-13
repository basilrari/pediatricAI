import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface TranscriptionResultPayload {
	text: string;
	isFinal: boolean;
}

interface TranscriptionStatePayload {
	active: boolean;
	reason?: string;
}

interface TranscriptionBridgePlugin {
	startEnglishTranscription(): Promise<void>;
	stopTranscription(): Promise<{ finalText?: string }>;
	addListener(
		eventName: 'transcriptionResult' | 'transcriptionState' | 'transcriptionError',
		listenerFunc: (payload: any) => void
	): Promise<PluginListenerHandle>;
}

const TranscriptionBridge = registerPlugin<TranscriptionBridgePlugin>('PediatricsAiTranscription');

export interface LiveTranscriptionSession {
	stop(): Promise<string>;
}

interface BrowserSpeechRecognitionConstructor {
	new (): BrowserSpeechRecognition;
}

interface BrowserSpeechRecognitionEvent {
	results: {
		length: number;
		[itemIndex: number]: {
			isFinal: boolean;
			[alternativeIndex: number]: {
				transcript: string;
			};
		};
	};
}

interface BrowserSpeechRecognition {
	lang: string;
	interimResults: boolean;
	continuous: boolean;
	start(): void;
	stop(): void;
	onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
	onerror: ((event: { error?: string }) => void) | null;
	onend: (() => void) | null;
	onstart: (() => void) | null;
}

function getBrowserRecognitionConstructor() {
	if (typeof window === 'undefined') return null;
	const ctor = (window as Window & { SpeechRecognition?: BrowserSpeechRecognitionConstructor })
		.SpeechRecognition;
	if (ctor) return ctor;
	return (window as Window & { webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor })
		.webkitSpeechRecognition ?? null;
}

function startBrowserLiveEnglishTranscription(
	onResult: (text: string, isFinal: boolean) => void,
	onStateChange?: (active: boolean, reason?: string) => void
): LiveTranscriptionSession {
	const SpeechRecognitionCtor = getBrowserRecognitionConstructor();
	if (!SpeechRecognitionCtor) {
		throw new Error('Speech recognition is not available in this browser.');
	}

	const recognition = new SpeechRecognitionCtor();
	let latestText = '';
	recognition.lang = 'en-US';
	recognition.interimResults = true;
	recognition.continuous = true;
	recognition.onresult = (event) => {
		const lastIndex = event.results.length - 1;
		if (lastIndex < 0) return;
		const entry = event.results[lastIndex];
		const transcript = entry?.[0]?.transcript?.trim() ?? '';
		if (!transcript) return;
		latestText = transcript;
		onResult(transcript, Boolean(entry.isFinal));
	};
	recognition.onstart = () => onStateChange?.(true, 'ready');
	recognition.onend = () => onStateChange?.(false, 'stopped');
	recognition.onerror = () => onStateChange?.(false, 'error');
	recognition.start();

	return {
		async stop() {
			recognition.stop();
			return latestText;
		}
	};
}

export async function startLiveEnglishTranscription(
	onResult: (text: string, isFinal: boolean) => void,
	onStateChange?: (active: boolean, reason?: string) => void
): Promise<LiveTranscriptionSession> {
	if (!Capacitor.isNativePlatform()) {
		return startBrowserLiveEnglishTranscription(onResult, onStateChange);
	}

	let resultListenerHandle: PluginListenerHandle | null = null;
	let stateListenerHandle: PluginListenerHandle | null = null;
	let errorListenerHandle: PluginListenerHandle | null = null;
	let listenersClosed = false;

	const cleanupListeners = async () => {
		if (listenersClosed) return;
		listenersClosed = true;
		await resultListenerHandle?.remove();
		await stateListenerHandle?.remove();
		await errorListenerHandle?.remove();
		resultListenerHandle = null;
		stateListenerHandle = null;
		errorListenerHandle = null;
	};

	try {
		resultListenerHandle = await TranscriptionBridge.addListener('transcriptionResult', (payload) => {
			if (!payload?.text) return;
			onResult(payload.text, Boolean(payload.isFinal));
		});
		stateListenerHandle = await TranscriptionBridge.addListener('transcriptionState', (payload) => {
			onStateChange?.(Boolean(payload?.active), String(payload?.reason ?? ''));
		});
		errorListenerHandle = await TranscriptionBridge.addListener('transcriptionError', () => {
			onStateChange?.(false, 'error');
			void cleanupListeners();
		});

		await TranscriptionBridge.startEnglishTranscription();

		return {
			async stop() {
				if (listenersClosed) {
					onStateChange?.(false, 'stopped');
					return '';
				}

				try {
					const response = await TranscriptionBridge.stopTranscription();
					return response?.finalText ?? '';
				} finally {
					onStateChange?.(false, 'stopped');
					await cleanupListeners();
				}
			}
		};
	} catch (error) {
		await cleanupListeners();
		// If native bridge fails to initialize, fall back to browser speech recognition when available.
		try {
			return startBrowserLiveEnglishTranscription(onResult, onStateChange);
		} catch {
			throw error instanceof Error ? error : new Error('Native transcription failed to start.');
		}
	}
}

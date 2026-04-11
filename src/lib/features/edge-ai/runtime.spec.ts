import { describe, expect, it } from 'vitest';

import { describeEdgeAiReadiness } from './runtime';
import type { EdgeAiStatus } from './types';

const baseStatus: EdgeAiStatus = {
	platform: 'android',
	runtime: 'stub',
	backend: 'cpu',
	nativeBridgeAvailable: true,
	initialized: false,
	modelLoaded: false,
	supportedFeatures: [],
	notes: []
};

describe('describeEdgeAiReadiness', () => {
	it('describes the web shell state', () => {
		expect(
			describeEdgeAiReadiness({
				...baseStatus,
				platform: 'web',
				nativeBridgeAvailable: false
			})
		).toContain('Web shell ready');
	});

	it('describes the native stub state before LiteRT integration', () => {
		expect(
			describeEdgeAiReadiness({
				...baseStatus,
				initialized: true
			})
		).toContain('Complete model warmup before generation');
	});
});

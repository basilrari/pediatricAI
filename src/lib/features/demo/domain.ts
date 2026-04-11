export type InputMode = 'voice' | 'photo';

export interface PatientProfile {
	id: string;
	name: string;
	fullName: string;
	ageLabel: string;
	greeting: string;
	dob: string;
	bloodType: string;
	allergies: string[];
	avatarUrl: string;
}

export interface GrowthMetric {
	id: string;
	label: string;
	value: string;
	subtitle: string;
	icon: string;
	tone: 'primary' | 'secondary' | 'tertiary';
	trendBars: number[];
}

export interface ReportItem {
	id: string;
	title: string;
	subtitle: string;
	timeLabel: string;
	icon: string;
	tone: 'primary' | 'secondary' | 'tertiary';
}

export interface CapturePreset {
	id: string;
	mode: InputMode;
	label: string;
	text: string;
}

export interface NextVisitCard {
	eyebrow: string;
	title: string;
	body: string;
}

export const capturePresets: CapturePreset[] = [
	{
		id: 'voice-1',
		mode: 'voice',
		label: 'Respiratory note',
		text: 'Please describe cough, breathing effort, appetite, hydration, and sleep since the last visit.'
	},
	{
		id: 'voice-2',
		mode: 'voice',
		label: 'Medication note',
		text: 'Please describe current medications, timing, side effects, and response over the last 48 hours.'
	},
	{
		id: 'photo-1',
		mode: 'photo',
		label: 'Skin/photo note',
		text: 'Captured photo attached. Add lesion location, color, spread, and any fever or pain.'
	}
];

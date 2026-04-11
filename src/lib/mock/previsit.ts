export type AppTab = 'home' | 'reports' | 'record' | 'profile';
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

export const patient: PatientProfile = {
	id: 'leo-rivera',
	name: 'Leo',
	fullName: 'Leo Mateo Rivera',
	ageLabel: '3 Years',
	greeting: "Everything looks calm today. I'm ready to help with Leo's pre-visit summary.",
	dob: 'April 18, 2023',
	bloodType: 'O Positive',
	allergies: ['Amoxicillin rash', 'Peanut sensitivity'],
	avatarUrl:
		'https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=900&q=80'
};

export const homeHighlights = [
	{
		id: 'visit',
		eyebrow: 'Next visit',
		title: 'Well-child follow up tomorrow at 9:30 AM',
		body: 'Dummy data only for now. This card can later be fed from your scheduling or webhook flow.'
	},
	{
		id: 'summary',
		eyebrow: 'Draft summary',
		title: 'Mild cough for 2 days, normal appetite, sleep slightly interrupted',
		body: 'Generated from a mock recording and last report until you provide the real workflow.'
	},
	{
		id: 'rag',
		eyebrow: 'Chart context',
		title: 'Immunizations current, allergy flag visible, growth trending as expected',
		body: 'This is a placeholder for future RAG-backed chart retrieval.'
	}
] as const;

export const initialGrowthMetrics: GrowthMetric[] = [
	{
		id: 'weight',
		label: 'Weight Velocity',
		value: '+180g',
		subtitle: '/month',
		icon: 'monitor_weight',
		tone: 'primary',
		trendBars: [40, 52, 47, 68, 73, 90]
	},
	{
		id: 'height',
		label: 'Height Percentile',
		value: '78th',
		subtitle: 'rank',
		icon: 'straighten',
		tone: 'secondary',
		trendBars: [30, 42, 58, 71, 79, 84]
	},
	{
		id: 'head',
		label: 'Head Circumference',
		value: '51st',
		subtitle: 'rank',
		icon: 'face',
		tone: 'tertiary',
		trendBars: [35, 39, 44, 55, 63, 66]
	}
];

export const initialReports: ReportItem[] = [
	{
		id: 'rep-1',
		title: 'Pre-visit symptom note',
		subtitle: 'Dry cough overnight, playful this morning, no fever',
		timeLabel: '10:45 AM',
		icon: 'prescriptions',
		tone: 'primary'
	},
	{
		id: 'rep-2',
		title: 'Immunization record',
		subtitle: 'Routine vaccine review completed at prior visit',
		timeLabel: 'Yesterday',
		icon: 'vaccines',
		tone: 'secondary'
	},
	{
		id: 'rep-3',
		title: 'CBC and iron panel',
		subtitle: 'Normal hemoglobin, continue iron-rich foods',
		timeLabel: 'Apr 7',
		icon: 'lab_profile',
		tone: 'tertiary'
	}
];

export const capturePresets: CapturePreset[] = [
	{
		id: 'voice-1',
		mode: 'voice',
		label: 'Mild respiratory note',
		text: 'Leo developed a mild cough after daycare yesterday. He slept a little less, but he is still playful and drinking fluids well.'
	},
	{
		id: 'voice-2',
		mode: 'voice',
		label: 'Medication reaction note',
		text: 'Leo had a faint rash after the noon medication dose. No breathing issues, no swelling, and the rash improved within an hour.'
	},
	{
		id: 'photo-1',
		mode: 'photo',
		label: 'Skin photo summary',
		text: 'Captured photo of a light pink patch on the left forearm. No drainage, no crusting, and no rapid spread reported.'
	}
];

export const reportArchiveHint =
	'Webhook wiring will be added later. For now, interactions stay local with dummy pediatric data.';

import type { DocumentKind, KycDocument, PartnerService, ProviderType, ServiceCategory } from '@/types/domain';

/** Localities used across the Need web app. */
export const KOZHIKODE_AREAS = [
	'Mavoor Road',
	'Nadakkavu',
	'Thondayad Bypass',
	'Eranhipaalam',
	'Kallai Road',
	'Meenchanda',
	'West Hill',
	'Kovoor',
	'Palayam',
	'SM Street'
];

export const TIME_SLOTS = [
	'Express (Within 60 mins)',
	'09:00 AM - 11:00 AM',
	'11:00 AM - 01:00 PM',
	'02:00 PM - 04:00 PM',
	'04:00 PM - 06:00 PM',
	'06:00 PM - 08:00 PM'
];

/** Default platform commission; the real rate comes from the API (profile.commissionRate). */
export const COMMISSION_RATE = 0.15;

export function documentsFor(type: ProviderType, categories: ServiceCategory[]): KycDocument[] {
	const docs: { kind: DocumentKind; label: string; required: boolean }[] = [
		{ kind: 'aadhaar', label: 'Aadhaar card (owner)', required: true },
		{ kind: 'pan', label: type === 'Agency' ? 'Business PAN' : 'PAN card', required: true },
		{ kind: 'bank', label: 'Cancelled cheque / bank proof', required: true }
	];
	if (categories.includes('Electrical')) {
		docs.push({ kind: 'license', label: 'KSEB electrical licence', required: true });
	}
	if (type === 'Agency') {
		docs.push({ kind: 'gst', label: 'GST registration certificate', required: false });
	}
	return docs.map((d) => ({ ...d, uploaded: false }));
}

/** Starter templates offered when a partner adds a service — taken from the customer catalogue. */
export const SERVICE_TEMPLATES: Record<ServiceCategory, Omit<PartnerService, 'id' | 'active' | 'availableToday' | 'rating' | 'reviews'>[]> = {
	'AC Repair': [
		{
			name: 'Split AC Foam-Jet Deep Service',
			category: 'AC Repair',
			price: 599,
			duration: '60 mins',
			tag: 'Most Booked',
			description: 'Complete indoor & outdoor unit foam-jet cleaning for better cooling and lower KSEB bills.',
			inclusions: ['Filter, cooling coil & drain tray deep wash', 'Outdoor condenser jet cleaning', 'Gas pressure & cooling temperature check', '30-day service warranty']
		},
		{
			name: 'AC Gas Refill & Leak Check',
			category: 'AC Repair',
			price: 1899,
			duration: '90 mins',
			tag: 'Same Day Fix',
			description: 'Nitrogen leak testing, vacuuming, and full R32/R410A refrigerant refill for split or window ACs.',
			inclusions: ['Nitrogen pressure leak detection', 'Minor brazing & flare nut tightening', 'Complete gas top-up & cooling check']
		}
	],
	Cleaning: [
		{
			name: '2BHK Full Home Deep Cleaning',
			category: 'Cleaning',
			price: 2499,
			duration: '4 hrs',
			tag: 'Top Agency',
			description: 'End-to-end mechanized scrubbing, bathroom descaling, kitchen degreasing, and balcony wash.',
			inclusions: ['3 trained staff with industrial vacuum & scrubbers', 'Kitchen chimney exterior & cabinet wipe-down', '2 bathrooms complete acid-free descaling', 'Window grills, fans & floor polishing']
		},
		{
			name: 'Doorstep Car Interior & Wash',
			category: 'Cleaning',
			price: 699,
			duration: '90 mins',
			tag: 'Eco Products',
			description: 'Complete doorstep foam wash, vacuuming, dashboard polish, and seat stain removal.',
			inclusions: ['Exterior snow-foam wash & wax', 'Deep seat & carpet vacuuming', 'Dashboard, trim & tyre dressing']
		}
	],
	Plumbing: [
		{
			name: 'Leaking Pipe & Tap Repair',
			category: 'Plumbing',
			price: 249,
			duration: '45 mins',
			tag: '30m Arrival',
			description: 'Quick inspection and repair of concealed or exposed pipe leaks, mixer taps, and angle valves.',
			inclusions: ['Inspection & leak source detection', 'Tap washer / cartridge replacement', 'Teflon sealing & pressure testing', 'Spare parts billed at actuals if needed']
		},
		{
			name: 'Overhead Water Tank Cleaning',
			category: 'Plumbing',
			price: 799,
			duration: '75 mins',
			tag: '6-Stage Wash',
			description: 'Hygienic 6-stage mechanized dewatering, sludge removal, high-pressure jet wash & UV treatment.',
			inclusions: ['Up to 1500L tank capacity', 'Sludge vacuuming & high-pressure wall wash', 'Anti-bacterial food-grade sanitization']
		}
	],
	Electrical: [
		{
			name: 'Switchboard & MCB Repair',
			category: 'Electrical',
			price: 199,
			duration: '30 mins',
			tag: 'KSEB Licensed',
			description: 'Safe repair or replacement of burnt sockets, regulators, modular switches, and tripping MCBs.',
			inclusions: ['Circuit load & earthing check', 'Up to 3 switch/socket replacements', 'Loose wiring & short-circuit troubleshooting']
		},
		{
			name: 'Inverter & Battery Installation',
			category: 'Electrical',
			price: 499,
			duration: '90 mins',
			tag: 'Verified Pro',
			description: 'Single or double battery inverter setup with dedicated backup line integration to your DB.',
			inclusions: ['Inverter & battery terminal setup', 'Distribution board phase wiring', 'Backup load & changeover testing']
		}
	]
};

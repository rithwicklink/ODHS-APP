import type {
	DocumentKind,
	Job,
	KycDocument,
	PartnerProfile,
	PartnerService,
	Payout,
	ProviderType,
	ServiceCategory,
	TeamMember
} from '@/types/domain';

/** Localities used across the KozhiCare web app. */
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

/** Platform commission taken from each completed job. */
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

export const CUSTOMER_NAMES = ['Anjali Menon', 'Faisal Rahman', 'Lakshmi Nair', 'Arjun Das', 'Fathima Beevi', 'Vishnu Prasad', 'Sreeja K.', 'Mohammed Shafi'];

// ---------------------------------------------------------------------------
// Demo account: log in with 98765 43210 (any 4-digit OTP) to explore a fully
// populated agency without going through registration.
// ---------------------------------------------------------------------------

export const DEMO_PHONE = '9876543210';

export const demoProfile: PartnerProfile = {
	id: 'PTR-1042',
	phone: DEMO_PHONE,
	providerType: 'Agency',
	businessName: 'Malabar Deep Cleaners',
	ownerName: 'Suresh Kumar',
	email: 'ops@malabardeep.example',
	baseLocation: 'Mavoor Road',
	serviceAreas: ['Mavoor Road', 'Nadakkavu', 'Eranhipaalam', 'Palayam'],
	categories: ['Cleaning', 'Plumbing'],
	staffCount: 45,
	gstin: '32ABCDE1234F1Z5',
	documents: documentsFor('Agency', ['Cleaning', 'Plumbing']).map((d) => ({ ...d, uploaded: true })),
	bank: { accountHolder: 'Malabar Deep Cleaners', accountNumber: '50100234567812', ifsc: 'HDFC0001234' },
	verificationStatus: 'verified',
	rating: 4.9,
	joinedAt: '2025-03-14T09:00:00.000Z'
};

export const demoServices: PartnerService[] = [
	{ ...SERVICE_TEMPLATES.Cleaning[0], id: 'full-home-deep-clean', active: true, availableToday: true, rating: 4.9, reviews: 512 },
	{ ...SERVICE_TEMPLATES.Cleaning[1], id: 'car-interior-spa', active: true, availableToday: false, rating: 4.8, reviews: 190 },
	{ ...SERVICE_TEMPLATES.Plumbing[1], id: 'water-tank-clean', active: false, availableToday: false, rating: 4.9, reviews: 320 }
];

export const demoTeam: TeamMember[] = [
	{ id: 'tm-1', name: 'Biju Thomas', phone: '9847012345', skill: 'Cleaning', active: true },
	{ id: 'tm-2', name: 'Rasheed P.', phone: '9846098765', skill: 'Cleaning', active: true },
	{ id: 'tm-3', name: 'Manoj V.', phone: '9895011122', skill: 'Plumbing', active: false }
];

const daysAgo = (n: number, hour = 10) => {
	const d = new Date();
	d.setDate(d.getDate() - n);
	d.setHours(hour, 0, 0, 0);
	return d.toISOString();
};

export const demoJobs: Job[] = [
	{
		id: 'KC-5120',
		serviceId: 'full-home-deep-clean',
		serviceName: '2BHK Full Home Deep Cleaning',
		category: 'Cleaning',
		customerName: 'Anjali Menon',
		customerPhone: '9895123456',
		address: 'Flat 4B, Pearl Residency, Nadakkavu, Kozhikode',
		locationType: 'Home',
		date: new Date().toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
		timeSlot: '02:00 PM - 04:00 PM',
		notes: 'Two cats at home — please keep the balcony door closed.',
		amount: 2499,
		paymentMethod: 'pay_after',
		paymentStatus: 'Pay After Service',
		status: 'Accepted',
		otp: '4821',
		distanceKm: 2.4,
		assignedTo: 'tm-1',
		createdAt: daysAgo(0, 8)
	},
	{
		id: 'KC-4987',
		serviceId: 'car-interior-spa',
		serviceName: 'Doorstep Car Interior & Wash',
		category: 'Cleaning',
		customerName: 'Faisal Rahman',
		customerPhone: '9847654321',
		address: 'Near Malabar Christian College, Palayam, Kozhikode',
		locationType: 'Office',
		date: '',
		timeSlot: '09:00 AM - 11:00 AM',
		notes: '',
		amount: 699,
		paymentMethod: 'pay_now',
		paymentStatus: 'Paid',
		status: 'Completed',
		otp: '1190',
		distanceKm: 3.1,
		assignedTo: 'tm-2',
		createdAt: daysAgo(1, 7),
		startedAt: daysAgo(1, 9),
		completedAt: daysAgo(1, 11),
		customerRating: 5
	},
	{
		id: 'KC-4810',
		serviceId: 'full-home-deep-clean',
		serviceName: '2BHK Full Home Deep Cleaning',
		category: 'Cleaning',
		customerName: 'Lakshmi Nair',
		customerPhone: '9961234567',
		address: 'Eranhipaalam Junction, Kozhikode',
		locationType: 'Home',
		date: '',
		timeSlot: '11:00 AM - 01:00 PM',
		notes: 'Post-renovation cleanup.',
		amount: 2499,
		paymentMethod: 'pay_after',
		paymentStatus: 'Collected',
		status: 'Completed',
		otp: '7734',
		distanceKm: 1.8,
		assignedTo: 'tm-1',
		createdAt: daysAgo(3, 8),
		startedAt: daysAgo(3, 11),
		completedAt: daysAgo(3, 15),
		customerRating: 4
	},
	{
		id: 'KC-4655',
		serviceId: 'water-tank-clean',
		serviceName: 'Overhead Water Tank Cleaning',
		category: 'Plumbing',
		customerName: 'Arjun Das',
		customerPhone: '9745001122',
		address: 'Mavoor Road, Kozhikode',
		locationType: 'Home',
		date: '',
		timeSlot: '04:00 PM - 06:00 PM',
		notes: '',
		amount: 799,
		paymentMethod: 'pay_now',
		paymentStatus: 'Paid',
		status: 'Cancelled',
		otp: '3301',
		distanceKm: 0.9,
		createdAt: daysAgo(5, 9)
	}
].map((j) => ({
	...j,
	date: j.date || new Date(j.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })
})) as Job[];

export const demoPayouts: Payout[] = [
	{ id: 'po-3', amount: 12840, date: daysAgo(2), status: 'Paid', reference: 'UTR 4021 8833 1290' },
	{ id: 'po-2', amount: 9615, date: daysAgo(9), status: 'Paid', reference: 'UTR 4021 7710 0442' },
	{ id: 'po-1', amount: 15320, date: daysAgo(16), status: 'Paid', reference: 'UTR 4021 6608 9917' }
];

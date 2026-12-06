export interface ServiceItem {
	id: string;
	name: string;
	category: 'Cleaning' | 'Plumbing' | 'Electrical' | 'AC Repair';
	providerName: string;
	providerType: 'Agency' | 'Individual';
	location: string;
	price: number;
	duration: string;
	rating: number;
	reviews: number;
	availableToday: boolean;
	tag: string;
	description: string;
	inclusions: string[];
}

export const servicesData: ServiceItem[] = [
	{
		id: 'ac-foam-wash',
		name: 'Split AC Foam-Jet Deep Service',
		category: 'AC Repair',
		providerName: 'Calicut CoolTech AC Care',
		providerType: 'Agency',
		location: 'Thondayad Bypass',
		price: 599,
		duration: '60 mins',
		rating: 4.9,
		reviews: 340,
		availableToday: true,
		tag: 'Most Booked',
		description: 'Complete indoor & outdoor unit foam-jet cleaning for better cooling and lower KSEB bills.',
		inclusions: [
			'Filter, cooling coil & drain tray deep wash',
			'Outdoor condenser jet cleaning',
			'Gas pressure & cooling temperature check',
			'30-day service warranty'
		]
	},
	{
		id: 'full-home-deep-clean',
		name: '2BHK Full Home Deep Cleaning',
		category: 'Cleaning',
		providerName: 'Malabar Deep Cleaners',
		providerType: 'Agency',
		location: 'Mavoor Road',
		price: 2499,
		duration: '4 hrs',
		rating: 4.9,
		reviews: 512,
		availableToday: true,
		tag: 'Top Agency',
		description: 'End-to-end mechanized scrubbing, bathroom descaling, kitchen degreasing, and balcony wash.',
		inclusions: [
			'3 trained staff with industrial vacuum & scrubbers',
			'Kitchen chimney exterior & cabinet wipe-down',
			'2 bathrooms complete acid-free descaling',
			'Window grills, fans & floor polishing'
		]
	},
	{
		id: 'pipe-leak-fix',
		name: 'Leaking Pipe & Tap Repair',
		category: 'Plumbing',
		providerName: 'Shaji Plumbing Works',
		providerType: 'Individual',
		location: 'Eranhipaalam',
		price: 249,
		duration: '45 mins',
		rating: 4.8,
		reviews: 215,
		availableToday: true,
		tag: '30m Arrival',
		description: 'Quick inspection and repair of concealed or exposed pipe leaks, mixer taps, and angle valves.',
		inclusions: [
			'Inspection & leak source detection',
			'Tap washer / cartridge replacement',
			'Teflon sealing & pressure testing',
			'Spare parts billed at actuals if needed'
		]
	},
	{
		id: 'switchboard-repair',
		name: 'Switchboard & MCB Repair',
		category: 'Electrical',
		providerName: 'Rajan K. (Master Electrician)',
		providerType: 'Individual',
		location: 'Nadakkavu',
		price: 199,
		duration: '30 mins',
		rating: 4.9,
		reviews: 410,
		availableToday: true,
		tag: 'KSEB Licensed',
		description: 'Safe repair or replacement of burnt sockets, regulators, modular switches, and tripping MCBs.',
		inclusions: [
			'Circuit load & earthing check',
			'Up to 3 switch/socket replacements',
			'Loose wiring & short-circuit troubleshooting'
		]
	},
	{
		id: 'car-interior-spa',
		name: 'Doorstep Car Interior & Wash',
		category: 'Cleaning',
		providerName: 'Zamorin Car & Sofa Spa',
		providerType: 'Agency',
		location: 'West Hill',
		price: 699,
		duration: '90 mins',
		rating: 4.8,
		reviews: 190,
		availableToday: false,
		tag: 'Eco Products',
		description: 'Complete doorstep foam wash, vacuuming, dashboard polish, and seat stain removal.',
		inclusions: [
			'Exterior snow-foam wash & wax',
			'Deep seat & carpet vacuuming',
			'Dashboard, trim & tyre dressing'
		]
	},
	{
		id: 'inverter-install',
		name: 'Inverter & Battery Installation',
		category: 'Electrical',
		providerName: 'ElectroFix Malabar Solutions',
		providerType: 'Agency',
		location: 'Kallai Road',
		price: 499,
		duration: '90 mins',
		rating: 4.8,
		reviews: 275,
		availableToday: true,
		tag: 'Verified Pro',
		description: 'Single or double battery inverter setup with dedicated backup line integration to your DB.',
		inclusions: [
			'Inverter & battery terminal setup',
			'Distribution board phase wiring',
			'Backup load & changeover testing'
		]
	},
	{
		id: 'water-tank-clean',
		name: 'Overhead Water Tank Cleaning',
		category: 'Plumbing',
		providerName: 'AquaFlow Plumbing Syndicate',
		providerType: 'Agency',
		location: 'Meenchanda',
		price: 799,
		duration: '75 mins',
		rating: 4.9,
		reviews: 320,
		availableToday: false,
		tag: '6-Stage Wash',
		description: 'Hygienic 6-stage mechanized dewatering, sludge removal, high-pressure jet wash & UV treatment.',
		inclusions: [
			'Up to 1500L tank capacity',
			'Sludge vacuuming & high-pressure wall wash',
			'Anti-bacterial food-grade sanitization'
		]
	},
	{
		id: 'ac-gas-refill',
		name: 'AC Gas Refill & Leak Check',
		category: 'AC Repair',
		providerName: 'BreezeCare AC & Fridge Pros',
		providerType: 'Individual',
		location: 'Kovoor',
		price: 1899,
		duration: '90 mins',
		rating: 4.7,
		reviews: 165,
		availableToday: true,
		tag: 'Same Day Fix',
		description: 'Nitrogen leak testing, vacuuming, and full R32/R410A refrigerant refill for split or window ACs.',
		inclusions: [
			'Nitrogen pressure leak detection',
			'Minor brazing & flare nut tightening',
			'Complete gas top-up & cooling check'
		]
	}
];
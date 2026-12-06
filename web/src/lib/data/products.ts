export interface ProductItem {
	id: string;
	name: string;
	category: 'Cleaning' | 'Electrical' | 'Repair & Tools';
	sellerName: string;
	location: string;
	price: number;
	originalPrice?: number;
	unit: string;
	rating: number;
	tag: string;
	description: string;
	inStock: boolean;
}

export const productsData: ProductItem[] = [
	{
		id: 'prod-1',
		name: 'Heavy-Duty Microfiber Spin Mop Set',
		category: 'Cleaning',
		sellerName: 'Malabar Cleaning Supplies',
		location: 'Mavoor Road',
		price: 799,
		originalPrice: 1099,
		unit: '1 Set + 2 Refills',
		rating: 4.8,
		tag: 'Bestseller',
		description: '360-degree stainless steel wringer bucket with ultra-absorbent microfiber heads.',
		inStock: true
	},
	{
		id: 'prod-2',
		name: 'Organic Floor & Tile Disinfectant',
		category: 'Cleaning',
		sellerName: 'Zamorin Eco Home',
		location: 'Nadakkavu',
		price: 249,
		unit: '2 Litre Can',
		rating: 4.9,
		tag: 'Eco-Friendly',
		description: 'Lemongrass-infused non-toxic floor cleaner safe for kids, pets, and granite tiles.',
		inStock: true
	},
	{
		id: 'prod-3',
		name: 'No-Dust Soft Grass Broom',
		category: 'Cleaning',
		sellerName: 'Calicut Home Mart',
		location: 'Palayam',
		price: 179,
		unit: 'Pack of 2',
		rating: 4.7,
		tag: 'Daily Essential',
		description: 'Long ergonomic handle with washable synthetic bristles that leave zero dust behind.',
		inStock: true
	},
	{
		id: 'prod-4',
		name: '4-Socket Surge Protector Extension Board',
		category: 'Electrical',
		sellerName: 'Kallai Electrical Hub',
		location: 'Kallai Road',
		price: 499,
		originalPrice: 650,
		unit: '3 Meter Cord',
		rating: 4.9,
		tag: 'ISI Certified',
		description: 'Heavy-duty 10A extension strip with individual switches, fuse protection, and USB ports.',
		inStock: true
	},
	{
		id: 'prod-5',
		name: '12W Cool Daylight LED Bulb Pack',
		category: 'Electrical',
		sellerName: 'ElectroFix Malabar',
		location: 'Thondayad Bypass',
		price: 399,
		unit: 'Pack of 4',
		rating: 4.8,
		tag: '2-Yr Warranty',
		description: 'High-lumen energy-saving LED bulbs with built-in 4kV voltage surge protection.',
		inStock: true
	},
	{
		id: 'prod-6',
		name: '32-Piece Home Repair & Screwdriver Kit',
		category: 'Repair & Tools',
		sellerName: 'SM Street Hardware',
		location: 'SM Street',
		price: 649,
		originalPrice: 899,
		unit: '1 Carry Case',
		rating: 4.9,
		tag: 'Top Rated',
		description: 'Includes magnetic screwdriver bits, combination pliers, claw hammer, tester, and measuring tape.',
		inStock: true
	},
	{
		id: 'prod-7',
		name: 'Waterproof Pipe Sealant & Teflon Tape Combo',
		category: 'Repair & Tools',
		sellerName: 'AquaFlow Hardware',
		location: 'Meenchanda',
		price: 189,
		unit: '1 Putty + 3 Tapes',
		rating: 4.7,
		tag: 'Quick Fix',
		description: 'Instant leak-stop epoxy putty and high-density PTFE thread seal tape for taps and PVC joints.',
		inStock: true
	},
	{
		id: 'prod-8',
		name: 'Heavy-Duty Bathroom Descaler & Brush Kit',
		category: 'Cleaning',
		sellerName: 'Malabar Cleaning Supplies',
		location: 'Mavoor Road',
		price: 329,
		unit: '1L Liquid + 2 Brushes',
		rating: 4.8,
		tag: 'Value Combo',
		description: 'Removes tough hard-water stains, soap scum, and rust from tiles and steel fittings.',
		inStock: true
	}
];
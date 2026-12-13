/** Public service catalogue of the Need API: categories, services and time slots (no sign-in needed). */
import { apiRequest } from './client';
import { CITY_SLUG } from './me';

export type ProviderType = 'Agency' | 'Individual';

export interface ServiceItem {
	/** The service slug, e.g. 'ac-foam-wash'. */
	id: string;
	name: string;
	/** Category name, e.g. 'AC Repair'. */
	category: string;
	/** Category code, e.g. 'ac_repair'. */
	categoryCode: string;
	providerName: string;
	providerType: ProviderType;
	/** Locality where the provider is based. */
	location: string;
	/** Rupees. */
	price: number;
	/** e.g. '60 mins', '4 hrs' */
	duration: string;
	durationMinutes: number;
	rating: number;
	reviews: number;
	availableToday: boolean;
	tag: string | null;
	description: string;
	inclusions: string[];
}

export interface Provider {
	name: string;
	type: ProviderType;
	locality: string;
	rating: number;
	ratingCount: number;
	experienceYears: number | null;
	staffCount: number | null;
	joinedAt: string;
}

export interface ServiceDetail extends ServiceItem {
	city: string;
	citySlug: string;
	provider: Provider;
}

export interface ServicePage {
	items: ServiceItem[];
	total: number;
	limit: number;
	offset: number;
}

export interface Category {
	code: string;
	name: string;
	requiresLicense: boolean;
	serviceCount: number;
}

export interface TimeSlot {
	id: number;
	label: string;
	isExpress: boolean;
	startsAt: string | null;
	endsAt: string | null;
	/** False when it can no longer be booked for the date asked for. */
	available: boolean;
}

export type ServiceSort = 'rating' | 'popular' | 'price_asc' | 'price_desc';

export interface ServiceQuery {
	category?: string;
	q?: string;
	availableToday?: boolean;
	providerType?: 'agency' | 'individual';
	/** Locality id where the provider is based. */
	locality?: number;
	sort?: ServiceSort;
	limit?: number;
	offset?: number;
}

function queryString(params: object): string {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
	}
	const text = search.toString();
	return text ? `?${text}` : '';
}

export const listCategories = (city = CITY_SLUG) => apiRequest<Category[]>(`/categories${queryString({ city })}`);

export const listServices = (query: ServiceQuery = {}, city = CITY_SLUG) =>
	apiRequest<ServicePage>(`/cities/${city}/services${queryString(query)}`);

export const getService = (slug: string) => apiRequest<ServiceDetail>(`/services/${encodeURIComponent(slug)}`);

/** `date` is YYYY-MM-DD (default: today in the city). */
export const listTimeSlots = (date?: string, city = CITY_SLUG) =>
	apiRequest<{ date: string; slots: TimeSlot[] }>(`/time-slots${queryString({ city, date })}`);

export const formatPrice = (rupees: number) =>
	`₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** YYYY-MM-DD for a date in the browser's local time (Kozhikode users are on IST). */
export function isoDate(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

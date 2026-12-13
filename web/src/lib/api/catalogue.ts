/** Public service catalogue of the Need API: categories, services, reviews and time slots (no sign-in needed). */
import { apiRequest } from './client';
import { CITY_SLUG } from './me';

export type ProviderType = 'Agency' | 'Individual';

/** The city's booking rules (same for every service in the city for now). */
export interface Policy {
	/** Rupees, added to the service price. */
	visitingFee: number;
	/** Rupees, added to the service price. */
	platformFee: number;
	/** Free cancellation until this many hours before the slot. */
	freeCancellationHours: number;
}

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
	/** Takes same-day bookings and a slot today still has room. */
	availableToday: boolean;
	tag: string | null;
	description: string;
	inclusions: string[];
	/** First photo, if the provider added any. */
	coverPhoto: string | null;
	policy: Policy;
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
	/** Number of localities the provider takes jobs in. */
	serviceAreaCount: number;
	/** The localities the provider takes jobs in. */
	serviceAreas: { id: number; name: string }[];
}

export interface Photo {
	url: string;
	caption: string | null;
}

export interface ServiceDetail extends ServiceItem {
	city: string;
	citySlug: string;
	provider: Provider;
	photos: Photo[];
	/** Up to 4 other services from the same provider. */
	moreFromProvider: ServiceItem[];
}

export interface Review {
	id: string;
	/** 1-5 */
	rating: number;
	comment: string | null;
	/** First name and last initial, e.g. 'Asha M.' */
	author: string;
	createdAt: string;
}

export interface ReviewPage {
	summary: { average: number; count: number; breakdown: Record<'1' | '2' | '3' | '4' | '5', number> };
	items: Review[];
	total: number;
	limit: number;
	offset: number;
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
	/** Why not: started already, Express on a later day, no same-day bookings, or the provider is full. */
	reason: 'past' | 'express_today_only' | 'no_same_day' | 'full' | null;
}

export interface TimeSlots {
	date: string;
	slots: TimeSlot[];
}

export type ServiceSort = 'rating' | 'popular' | 'price_asc' | 'price_desc';

export interface ServiceQuery {
	category?: string;
	q?: string;
	availableToday?: boolean;
	providerType?: 'agency' | 'individual';
	/** Locality id the provider serves. */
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

export const listReviews = (slug: string, limit = 5, offset = 0) =>
	apiRequest<ReviewPage>(`/services/${encodeURIComponent(slug)}/reviews${queryString({ limit, offset })}`);

/** The city's slots by time only. `date` is YYYY-MM-DD (default: today in the city). */
export const listTimeSlots = (date?: string, city = CITY_SLUG) =>
	apiRequest<TimeSlots>(`/time-slots${queryString({ city, date })}`);

/** Slots for one service: also closed when its provider is full, or it takes no same-day bookings. */
export const listServiceTimeSlots = (slug: string, date?: string) =>
	apiRequest<TimeSlots>(`/services/${encodeURIComponent(slug)}/time-slots${queryString({ date })}`);

/** Service price plus the city's visiting and platform fees. */
export const totalPrice = (service: ServiceItem) =>
	service.price + service.policy.visitingFee + service.policy.platformFee;

/** e.g. 'Free cancellation up to 2 hours before the slot' */
export function cancellationText(policy: Policy): string {
	const h = policy.freeCancellationHours;
	if (h === 0) return 'Free cancellation until the slot starts';
	return `Free cancellation up to ${h} ${h === 1 ? 'hour' : 'hours'} before the slot`;
}

/** e.g. 'No visiting or platform fee', 'Visiting fee ₹49' */
export function feesText(policy: Policy): string {
	const parts = [];
	if (policy.visitingFee > 0) parts.push(`Visiting fee ${formatPrice(policy.visitingFee)}`);
	if (policy.platformFee > 0) parts.push(`Platform fee ${formatPrice(policy.platformFee)}`);
	return parts.length ? parts.join(' + ') : 'No visiting or platform fee';
}

export const formatPrice = (rupees: number) =>
	`₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** YYYY-MM-DD for a date in the browser's local time (Kozhikode users are on IST). */
export function isoDate(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

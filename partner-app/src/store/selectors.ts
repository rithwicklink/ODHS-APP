import { COMMISSION_RATE } from '@/data/seed';
import type { Job, PartnerProfile, PartnerService, Payout, ServiceItem } from '@/types/domain';
import { isSameDay } from '@/utils/format';

/** What the partner keeps from a job after the platform commission. */
export const netAmount = (job: Pick<Job, 'amount'>) => Math.round(job.amount * (1 - COMMISSION_RATE));

export interface EarningsSummary {
	today: number;
	week: number;
	lifetime: number;
	completedToday: number;
	completedTotal: number;
	/** Cash collected for "pay after service" jobs; owed to the platform as commission. */
	cashInHand: number;
	/** Net earnings not yet paid out. */
	withdrawable: number;
	avgRating: number | null;
	/** Net earnings for each of the last 7 days, oldest first. */
	last7Days: { label: string; amount: number }[];
}

export function summarizeEarnings(jobs: Job[], payouts: Payout[], now = new Date()): EarningsSummary {
	const done = jobs.filter((j) => j.status === 'Completed' && j.completedAt);
	const weekAgo = new Date(now);
	weekAgo.setDate(weekAgo.getDate() - 6);
	weekAgo.setHours(0, 0, 0, 0);

	const last7Days = Array.from({ length: 7 }, (_, i) => {
		const d = new Date(weekAgo);
		d.setDate(weekAgo.getDate() + i);
		const amount = done.filter((j) => isSameDay(j.completedAt!, d)).reduce((s, j) => s + netAmount(j), 0);
		return { label: d.toLocaleDateString('en-IN', { weekday: 'narrow' }), amount };
	});

	const lifetime = done.reduce((s, j) => s + netAmount(j), 0);
	const paidOut = payouts.reduce((s, p) => s + p.amount, 0);
	const rated = done.filter((j) => j.customerRating);

	return {
		today: done.filter((j) => isSameDay(j.completedAt!, now)).reduce((s, j) => s + netAmount(j), 0),
		week: last7Days.reduce((s, d) => s + d.amount, 0),
		lifetime,
		completedToday: done.filter((j) => isSameDay(j.completedAt!, now)).length,
		completedTotal: done.length,
		cashInHand: done.filter((j) => j.paymentStatus === 'Collected').reduce((s, j) => s + j.amount, 0),
		withdrawable: Math.max(0, lifetime - paidOut),
		avgRating: rated.length ? Math.round((rated.reduce((s, j) => s + (j.customerRating ?? 0), 0) / rated.length) * 10) / 10 : null,
		last7Days
	};
}

export const upcomingJobs = (jobs: Job[]) => jobs.filter((j) => j.status === 'Accepted' || j.status === 'InProgress');

/**
 * Projects a partner service into the exact `ServiceItem` shape the customer
 * web app lists (see `src/lib/data/services.ts` in the SvelteKit project).
 */
export function toCustomerListing(service: PartnerService, profile: PartnerProfile): ServiceItem {
	return {
		id: service.id,
		name: service.name,
		category: service.category,
		providerName: profile.businessName,
		providerType: profile.providerType,
		location: profile.baseLocation,
		price: service.price,
		duration: service.duration,
		rating: service.rating,
		reviews: service.reviews,
		availableToday: service.availableToday,
		tag: service.tag,
		description: service.description,
		inclusions: service.inclusions
	};
}

export function registrationProgress(profile: PartnerProfile): number {
	const required = profile.documents.filter((d) => d.required);
	if (required.length === 0) return 1;
	return required.filter((d) => d.uploaded).length / required.length;
}

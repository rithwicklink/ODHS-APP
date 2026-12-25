/**
 * Partner API calls. Screens talk to the server only through `partnerApi`.
 *
 * Connected: sign-in (Google, test code), the partner's business (/partner/me)
 * and jobs (/partner/jobs). Not connected yet (still on-device only): editing
 * services, team, documents and payouts.
 */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { API_BASE_URL, ApiError, apiRequest } from '@/api/http';
import { documentsFor } from '@/data/seed';
import {
	SERVICE_CATEGORIES,
	type CancelCode,
	type Job,
	type JobStatus,
	type LocationType,
	type PartnerProfile,
	type PartnerService,
	type PaymentStatus,
	type ServiceCategory,
	type TeamMember
} from '@/types/domain';

// --- API shapes ---------------------------------------------------------------------

export interface AuthResponse {
	accessToken: string;
	refreshToken: string | null;
	hasPartner: boolean;
	user: { id: string; fullName: string | null; email: string | null; phone: string | null };
}

export interface PartnerMeOut {
	id: string;
	providerType: 'Agency' | 'Individual';
	businessName: string;
	ownerName: string;
	phone: string;
	email: string | null;
	verificationStatus: 'pending' | 'verified' | 'rejected';
	rejectionReason: string | null;
	city: string;
	baseLocality: string;
	serviceAreas: string[];
	categories: string[];
	staffCount: number | null;
	experienceYears: number | null;
	rating: number;
	ratingCount: number;
	commissionRate: number;
	offerTimeoutMinutes: number;
	joinedAt: string;
	team: TeamMember[];
	services: {
		id: string;
		name: string;
		category: string;
		price: number;
		duration: string;
		tag: string | null;
		description: string;
		inclusions: string[];
		active: boolean;
		availableToday: boolean;
		rating: number;
		reviews: number;
	}[];
}

export interface JobOut {
	code: string;
	status: 'searching' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
	cancelCode: CancelCode | null;
	cancelReason: string | null;
	service: { id: string; name: string; category: string; categoryCode: string };
	scheduledDate: string;
	timeSlot: { id: number; label: string; isExpress: boolean };
	notes: string;
	price: { amount: number; visitingFee: number; platformFee: number; total: number };
	paymentMethod: 'pay_now' | 'pay_after' | 'cod';
	paymentStatus: string;
	assignedMember: string | null;
	respondBy: string | null;
	createdAt: string;
	acceptedAt: string | null;
	startedAt: string | null;
	completedAt: string | null;
	cancelledAt: string | null;
	customer: { name: string; phone: string | null; address: string | null; locationType: 'home' | 'office' | 'other'; locality: string | null };
	partnerEarning: number;
	startCodeAttemptsLeft: number;
	pendingReschedule: {
		fromDate: string;
		fromSlot: string;
		toDate: string;
		toSlot: string;
		requestedAt: string;
		respondBy: string | null;
	} | null;
}

export type JobTab = 'new' | 'upcoming' | 'completed' | 'cancelled';

// --- mapping to the app's types ----------------------------------------------------------

const STATUS: Record<JobOut['status'], JobStatus> = {
	searching: 'Offered',
	accepted: 'Accepted',
	in_progress: 'InProgress',
	completed: 'Completed',
	cancelled: 'Cancelled'
};

const PAYMENT: Record<string, PaymentStatus> = {
	pending: 'Unpaid',
	pay_after_service: 'Pay After Service',
	collected: 'Collected',
	paid: 'Paid',
	refunded: 'Refunded'
};

const LOCATION: Record<JobOut['customer']['locationType'], LocationType> = { home: 'Home', office: 'Office', other: 'Other' };

const asCategory = (name: string): ServiceCategory =>
	(SERVICE_CATEGORIES as string[]).includes(name) ? (name as ServiceCategory) : 'Cleaning';

export function toJob(j: JobOut): Job {
	return {
		id: j.code,
		serviceId: j.service.id,
		serviceName: j.service.name,
		category: asCategory(j.service.category),
		customerName: j.customer.name,
		customerPhone: j.customer.phone,
		address: j.customer.address,
		locality: j.customer.locality,
		locationType: LOCATION[j.customer.locationType],
		scheduledDate: j.scheduledDate,
		timeSlot: j.timeSlot.label,
		isExpress: j.timeSlot.isExpress,
		notes: j.notes,
		amount: j.price.amount,
		earning: j.partnerEarning,
		paymentMethod: j.paymentMethod === 'pay_now' ? 'pay_now' : 'pay_after',
		paymentStatus: PAYMENT[j.paymentStatus] ?? 'Pay After Service',
		status: STATUS[j.status],
		cancelCode: j.cancelCode,
		cancelReason: j.cancelReason,
		assignedTo: j.assignedMember,
		respondBy: j.respondBy,
		startCodeAttemptsLeft: j.startCodeAttemptsLeft,
		pendingReschedule: j.pendingReschedule
			? {
					fromDate: j.pendingReschedule.fromDate,
					fromSlot: j.pendingReschedule.fromSlot,
					toDate: j.pendingReschedule.toDate,
					toSlot: j.pendingReschedule.toSlot,
					requestedAt: j.pendingReschedule.requestedAt,
					respondBy: j.pendingReschedule.respondBy
				}
			: null,
		createdAt: j.createdAt,
		acceptedAt: j.acceptedAt,
		startedAt: j.startedAt,
		completedAt: j.completedAt,
		cancelledAt: j.cancelledAt
	};
}

export function toProfile(me: PartnerMeOut): PartnerProfile {
	const categories = me.categories.filter((c): c is ServiceCategory => (SERVICE_CATEGORIES as string[]).includes(c));
	const verified = me.verificationStatus === 'verified';
	return {
		id: me.id,
		phone: me.phone,
		providerType: me.providerType,
		businessName: me.businessName,
		ownerName: me.ownerName,
		email: me.email ?? '',
		city: me.city,
		baseLocation: me.baseLocality,
		serviceAreas: me.serviceAreas,
		categories,
		staffCount: me.staffCount ?? undefined,
		experienceYears: me.experienceYears ?? undefined,
		// Document upload and bank details are not in the API yet
		documents: documentsFor(me.providerType, categories).map((d) => ({ ...d, uploaded: verified })),
		bank: { accountHolder: me.businessName, accountNumber: '', ifsc: '' },
		verificationStatus: me.verificationStatus,
		rejectionReason: me.rejectionReason,
		rating: me.rating,
		ratingCount: me.ratingCount,
		commissionRate: me.commissionRate,
		offerTimeoutMinutes: me.offerTimeoutMinutes,
		joinedAt: me.joinedAt
	};
}

export function toServices(me: PartnerMeOut): PartnerService[] {
	return me.services.map((s) => ({ ...s, category: asCategory(s.category), tag: s.tag ?? '' }));
}

// --- calls -----------------------------------------------------------------------------

const json = (body: unknown) => ({ method: 'POST' as const, body });

export const partnerApi = {
	/** Test sign-in: sends a code (printed in the server log, or the fixed DEV_OTP_CODE). */
	sendOtp: (phone: string) => apiRequest<{ expiresIn: number; resendAfter: number }>('/auth/otp/send', { ...json({ phone }), auth: false }),

	verifyOtp: (phone: string, code: string) =>
		apiRequest<AuthResponse>('/auth/otp/verify', { ...json({ phone, code, app: 'partner_app' }), auth: false }),

	/**
	 * Google sign-in in an in-app browser. Returns null when the partner closes it.
	 * The backend sends the browser back to `redirect` with ?code= (or ?error=).
	 */
	async signInWithGoogle(): Promise<AuthResponse | null> {
		const redirect = Linking.createURL('auth');
		const url = `${API_BASE_URL}/auth/google/login?app=partner_app&redirect=${encodeURIComponent(redirect)}`;
		const result = await WebBrowser.openAuthSessionAsync(url, redirect);
		if (result.type !== 'success') return null;
		const params = Linking.parse(result.url).queryParams ?? {};
		if (typeof params.error === 'string') throw new ApiError(400, params.error, googleErrorMessage(params.error));
		if (typeof params.code !== 'string') throw new ApiError(400, 'google_error', 'Google sign-in did not finish. Please try again.');
		return apiRequest<AuthResponse>('/auth/exchange', { ...json({ code: params.code }), auth: false });
	},

	logout: (refreshToken: string | null) =>
		apiRequest<void>('/auth/logout', { ...json({ refreshToken }), auth: false }).catch(() => undefined),

	getMe: () => apiRequest<PartnerMeOut>('/partner/me'),

	async listJobs(tab: JobTab, limit = 50): Promise<Job[]> {
		const page = await apiRequest<{ items: JobOut[] }>(`/partner/jobs?tab=${tab}&limit=${limit}`);
		return page.items.map(toJob);
	},

	getJob: async (code: string) => toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}`)),

	accept: async (code: string, memberId?: string) =>
		toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/accept`, json(memberId ? { memberId } : {}))),

	decline: async (code: string, reason?: string) =>
		toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/decline`, json(reason ? { reason } : {}))),

	start: async (code: string, startCode: string) =>
		toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/start`, json({ code: startCode }))),

	acceptReschedule: async (code: string) =>
		toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/reschedule/accept`, json({}))),

	declineReschedule: async (code: string, reason?: string) =>
		toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/reschedule/decline`, json(reason ? { reason } : {}))),

	complete: async (code: string) => toJob(await apiRequest<JobOut>(`/partner/jobs/${encodeURIComponent(code)}/complete`, json({}))),

	// --- not connected yet ------------------------------------------------------------

	async uploadDocument(_kind: string): Promise<{ url: string }> {
		throw new Error('Document upload is coming soon.');
	}
};

function googleErrorMessage(code: string): string {
	switch (code) {
		case 'access_denied':
			return 'Google sign-in was cancelled.';
		case 'login_expired':
			return 'The sign-in took too long. Please try again.';
		case 'account_blocked':
			return 'This account has been blocked. Contact Need support.';
		case 'email_not_verified':
			return 'Your Google email address is not verified.';
		default:
			return 'Google sign-in failed. Please try again.';
	}
}

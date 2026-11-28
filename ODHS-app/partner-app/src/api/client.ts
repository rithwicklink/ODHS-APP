/**
 * Partner API client.
 *
 * The customer web app has no backend yet (all data is in-memory mocks), so
 * this module simulates one with small delays. Every screen talks to the
 * network ONLY through `partnerApi`, so swapping in a real backend means
 * re-implementing these functions against `API_BASE_URL` — nothing else.
 */
import Constants from 'expo-constants';

import { CUSTOMER_NAMES, DEMO_PHONE, KOZHIKODE_AREAS, TIME_SLOTS } from '@/data/seed';
import type { Job, PartnerProfile, PartnerService } from '@/types/domain';
import { randomId } from '@/utils/format';

export const API_BASE_URL: string =
	(Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ?? 'https://api.kozhicare.example/v1';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface VerifyOtpResult {
	token: string;
	/** True when no partner account exists for this phone yet. */
	isNewPartner: boolean;
}

export const partnerApi = {
	async sendOtp(phone: string): Promise<{ requestId: string }> {
		await wait(600);
		return { requestId: `otp_${phone}_${Date.now()}` };
	},

	async verifyOtp(phone: string, code: string): Promise<VerifyOtpResult> {
		await wait(600);
		if (!/^\d{4}$/.test(code)) throw new Error('Enter the 4-digit code');
		return { token: `tok_${Date.now()}`, isNewPartner: phone !== DEMO_PHONE };
	},

	async submitRegistration(profile: PartnerProfile): Promise<PartnerProfile> {
		await wait(900);
		return { ...profile, verificationStatus: 'pending' };
	},

	/**
	 * In production the ops team reviews KYC documents. The mock approves on the
	 * first status check so the demo flow can continue.
	 */
	async fetchVerificationStatus(profile: PartnerProfile): Promise<PartnerProfile['verificationStatus']> {
		await wait(800);
		const allRequiredUploaded = profile.documents.every((d) => !d.required || d.uploaded);
		return allRequiredUploaded ? 'verified' : 'pending';
	},

	async uploadDocument(_kind: string): Promise<{ url: string }> {
		await wait(700);
		return { url: `https://files.kozhicare.example/${Date.now()}` };
	},

	async requestPayout(amount: number): Promise<{ reference: string }> {
		await wait(800);
		if (amount <= 0) throw new Error('Nothing to withdraw');
		return { reference: `UTR ${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(1000 + Math.random() * 9000)}` };
	}
};

/**
 * Stand-in for the realtime channel (WebSocket / FCM push) that delivers new
 * bookings from the customer app. Builds a plausible job for one of the
 * partner's active services.
 */
export function simulateIncomingJob(profile: PartnerProfile, services: PartnerService[], offerSeconds = 30): Job | null {
	const active = services.filter((s) => s.active);
	if (active.length === 0) return null;
	const service = active[Math.floor(Math.random() * active.length)];
	const areas = profile.serviceAreas.length ? profile.serviceAreas : KOZHIKODE_AREAS;
	const area = areas[Math.floor(Math.random() * areas.length)];
	const slot = service.availableToday && Math.random() < 0.35 ? TIME_SLOTS[0] : TIME_SLOTS[1 + Math.floor(Math.random() * (TIME_SLOTS.length - 1))];
	const now = new Date();
	const paymentMethod = Math.random() < 0.5 ? 'pay_now' : 'pay_after';
	return {
		id: randomId('KC'),
		serviceId: service.id,
		serviceName: service.name,
		category: service.category,
		customerName: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
		customerPhone: `98${Math.floor(10000000 + Math.random() * 89999999)}`,
		address: `${area}, Kozhikode`,
		locationType: Math.random() < 0.75 ? 'Home' : 'Office',
		date: now.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
		timeSlot: slot,
		notes: Math.random() < 0.4 ? 'Please call when you reach the gate.' : '',
		amount: service.price,
		paymentMethod,
		paymentStatus: paymentMethod === 'pay_now' ? 'Paid' : 'Pay After Service',
		status: 'Offered',
		otp: String(Math.floor(1000 + Math.random() * 9000)),
		distanceKm: Math.round((0.5 + Math.random() * 6) * 10) / 10,
		createdAt: now.toISOString(),
		expiresAt: new Date(now.getTime() + offerSeconds * 1000).toISOString()
	};
}

/**
 * Domain model for the KozhiCare Partner app.
 *
 * These types deliberately mirror the customer web app (SvelteKit, `../src/lib`)
 * so both sides speak the same language:
 *   - `ServiceItem`   ⇄ web `src/lib/data/services.ts`
 *   - `Job`           ⇄ web `BookedOrder` in `src/lib/state/booking.svelte.ts`
 *
 * When a real backend is introduced, move these into a shared package.
 */

export type ServiceCategory = 'Cleaning' | 'Plumbing' | 'Electrical' | 'AC Repair';
export const SERVICE_CATEGORIES: ServiceCategory[] = ['Cleaning', 'Plumbing', 'Electrical', 'AC Repair'];

export type ProviderType = 'Agency' | 'Individual';
export type LocationType = 'Home' | 'Office' | 'Other';
export type PaymentMethod = 'pay_now' | 'pay_after';

/** Exactly the shape the customer app renders in its catalogue. */
export interface ServiceItem {
	id: string;
	name: string;
	category: ServiceCategory;
	providerName: string;
	providerType: ProviderType;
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

/** A service as the partner owns and edits it. Provider fields come from the profile. */
export interface PartnerService {
	id: string;
	name: string;
	category: ServiceCategory;
	price: number;
	duration: string;
	tag: string;
	description: string;
	inclusions: string[];
	/** Listed in the customer catalogue. */
	active: boolean;
	/** Accepting same-day bookings. */
	availableToday: boolean;
	rating: number;
	reviews: number;
}

export type DocumentKind = 'aadhaar' | 'pan' | 'license' | 'gst' | 'bank';

export interface KycDocument {
	kind: DocumentKind;
	label: string;
	required: boolean;
	uploaded: boolean;
}

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export interface BankDetails {
	accountHolder: string;
	accountNumber: string;
	ifsc: string;
}

export interface PartnerProfile {
	id: string;
	phone: string;
	providerType: ProviderType;
	/** Agency name, or the professional's display name for individuals. */
	businessName: string;
	ownerName: string;
	email: string;
	baseLocation: string;
	serviceAreas: string[];
	categories: ServiceCategory[];
	/** Agencies only. */
	staffCount?: number;
	gstin?: string;
	/** Individuals only. */
	experienceYears?: number;
	/** e.g. KSEB electrical licence number. */
	licenseNo?: string;
	documents: KycDocument[];
	bank: BankDetails;
	verificationStatus: VerificationStatus;
	rating: number;
	joinedAt: string;
}

export type JobStatus = 'Offered' | 'Accepted' | 'InProgress' | 'Completed' | 'Cancelled' | 'Declined';

export interface Job {
	/** Same `KC-xxxx` id the customer sees in their booking history. */
	id: string;
	serviceId: string;
	serviceName: string;
	category: ServiceCategory;
	customerName: string;
	customerPhone: string;
	address: string;
	locationType: LocationType;
	date: string;
	timeSlot: string;
	notes: string;
	amount: number;
	paymentMethod: PaymentMethod;
	paymentStatus: 'Paid' | 'Pay After Service' | 'Collected';
	status: JobStatus;
	/** The customer's 4-digit Service Start OTP. Verified server-side in production. */
	otp: string;
	distanceKm: number;
	/** Agency team member handling the visit. */
	assignedTo?: string;
	createdAt: string;
	/** Offers only: ISO time after which the ping lapses. */
	expiresAt?: string;
	startedAt?: string;
	completedAt?: string;
	customerRating?: number;
}

export interface TeamMember {
	id: string;
	name: string;
	phone: string;
	skill: ServiceCategory;
	active: boolean;
}

export interface Payout {
	id: string;
	amount: number;
	date: string;
	status: 'Processing' | 'Paid';
	reference: string;
}

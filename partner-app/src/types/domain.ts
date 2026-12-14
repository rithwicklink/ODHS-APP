/**
 * Domain model for the Need Partner app.
 *
 * Filled from the backend (`../backend`) by `src/api/client.ts`:
 *   - `PartnerProfile`, `PartnerService`, `TeamMember` ⇄ GET /v1/partner/me
 *   - `Job`                                            ⇄ /v1/partner/jobs (code `KC-xxxx`, same as the customer sees)
 *   - `ServiceItem` is the customer catalogue shape (web `src/lib/api/catalogue.ts`)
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
	city: string;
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
	rejectionReason: string | null;
	rating: number;
	ratingCount: number;
	/** Platform commission on completed jobs, e.g. 0.15. */
	commissionRate: number;
	/** Minutes allowed to accept a new booking before it is cancelled. */
	offerTimeoutMinutes: number;
	joinedAt: string;
}

/**
 * New = waiting for you to accept (customer sees "Waiting for provider").
 * Same states as the backend: searching, accepted, in_progress, completed, cancelled.
 */
export type JobStatus = 'Offered' | 'Accepted' | 'InProgress' | 'Completed' | 'Cancelled';

/** Why a job was cancelled: you declined, you didn't answer in time, the customer, you, or Need support. */
export type CancelCode = 'declined' | 'no_response' | 'customer' | 'partner' | 'admin';

/** Unpaid = the customer chose Pay now, but online payment isn't live yet. */
export type PaymentStatus = 'Unpaid' | 'Paid' | 'Pay After Service' | 'Collected' | 'Refunded';

export interface RescheduleRequest {
	/** YYYY-MM-DD */
	fromDate: string;
	fromSlot: string;
	toDate: string;
	toSlot: string;
	requestedAt: string;
	/** Answer before this (ISO); no answer keeps the original time. */
	respondBy: string | null;
}

export interface Job {
	/** Same `KC-xxxx` code the customer sees in My Bookings. */
	id: string;
	serviceId: string;
	serviceName: string;
	category: ServiceCategory;
	/** First name only until you accept. */
	customerName: string;
	/** Shown once you accept. */
	customerPhone: string | null;
	/** Full address, shown once you accept. */
	address: string | null;
	locality: string | null;
	locationType: LocationType;
	/** YYYY-MM-DD */
	scheduledDate: string;
	timeSlot: string;
	isExpress: boolean;
	notes: string;
	/** Service price (what you collect for Pay after service). */
	amount: number;
	/** What you keep after the Need commission. */
	earning: number;
	paymentMethod: PaymentMethod;
	paymentStatus: PaymentStatus;
	status: JobStatus;
	cancelCode: CancelCode | null;
	cancelReason: string | null;
	/** Agency team member's name. */
	assignedTo: string | null;
	/** New jobs: accept before this time (ISO). */
	respondBy: string | null;
	/** Wrong start codes left before the job locks. */
	startCodeAttemptsLeft: number;
	/** The customer asked to move this job; answer before `respondBy`. */
	pendingReschedule: RescheduleRequest | null;
	createdAt: string;
	acceptedAt: string | null;
	startedAt: string | null;
	completedAt: string | null;
	cancelledAt: string | null;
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

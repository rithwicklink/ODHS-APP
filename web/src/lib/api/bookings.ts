/** Bookings of the signed-in customer (/v1/bookings). */
import { apiRequest } from './client';
import type { ServiceItem } from './catalogue';

export type BookingStatus = 'searching' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
export type CancelCode = 'declined' | 'no_response' | 'customer' | 'partner' | 'admin';
export type PaymentMethod = 'pay_now' | 'pay_after';
/**
 * applied: changed at once (not yet accepted); pending: waiting for the provider;
 * accepted / declined / expired (no answer): the provider's answer; withdrawn: booking cancelled or started.
 */
export type RescheduleStatus = 'applied' | 'pending' | 'accepted' | 'declined' | 'expired' | 'withdrawn';

export interface Reschedule {
	status: RescheduleStatus;
	/** YYYY-MM-DD */
	fromDate: string;
	fromSlot: string;
	toDate: string;
	toSlot: string;
	toSlotId: number;
	requestedAt: string;
	/** Pending only: the provider must answer before this. */
	respondBy: string | null;
	respondedAt: string | null;
	/** The provider's reason when declining. */
	reason: string | null;
}

export interface MyReview {
	rating: number;
	comment: string | null;
	createdAt: string;
	updatedAt: string;
	editableUntil: string;
}

export interface Booking {
	/** e.g. 'KC-1001' */
	code: string;
	status: BookingStatus;
	cancelCode: CancelCode | null;
	cancelReason: string | null;
	/** Cancelled by the customer inside the free-cancellation window. */
	lateCancellation: boolean;
	service: { id: string; name: string; category: string; categoryCode: string };
	provider: {
		name: string;
		type: 'Agency' | 'Individual';
		/** Shown while the booking is confirmed or in progress. */
		phone: string | null;
		/** The assigned team member's phone (agencies), same rule. */
		memberPhone: string | null;
	};
	/** YYYY-MM-DD */
	scheduledDate: string;
	timeSlot: { id: number; label: string; isExpress: boolean; startsAt: string | null; endsAt: string | null };
	/** id: the saved address (null if it was deleted since). */
	address: { id: string | null; locationType: 'home' | 'office' | 'other'; text: string; locality: string | null };
	notes: string;
	contactPhone: string;
	price: { amount: number; visitingFee: number; platformFee: number; total: number };
	paymentMethod: PaymentMethod;
	/** pending = unpaid; pay_after_service; collected; paid; refunded; failed */
	paymentStatus: string;
	assignedMember: string | null;
	/** While waiting: the provider must accept before this. */
	respondBy: string | null;
	/** Read out to the professional to start the job; null once finished. */
	startOtp: string | null;
	canCancel: boolean;
	freeCancellationUntil: string | null;
	createdAt: string;
	acceptedAt: string | null;
	startedAt: string | null;
	completedAt: string | null;
	cancelledAt: string | null;
	/** Oldest first. */
	reschedules: Reschedule[];
	/** A time change waiting for the provider. */
	pendingReschedule: Reschedule | null;
	canReschedule: boolean;
	reschedulesLeft: number;
	review: MyReview | null;
	/** Completed, and within 30 days of completion (add or edit the review). */
	canReview: boolean;
}

export interface BookingEvent {
	status: BookingStatus;
	actor: 'customer' | 'partner' | 'admin' | 'system';
	at: string;
	note: string | null;
}

export interface BookingDetail extends Booking {
	events: BookingEvent[];
}

export interface BookingPage {
	items: Booking[];
	total: number;
	limit: number;
	offset: number;
}

export interface NewBooking {
	/** Service slug. */
	serviceId: string;
	/** YYYY-MM-DD */
	date: string;
	timeSlotId: number;
	addressId: string;
	notes?: string;
	paymentMethod: PaymentMethod;
}

export const createBooking = (booking: NewBooking) =>
	apiRequest<BookingDetail>('/bookings', { method: 'POST', body: booking, auth: true });

export const listBookings = (view: 'upcoming' | 'past', limit = 20, offset = 0) =>
	apiRequest<BookingPage>(`/bookings?view=${view}&limit=${limit}&offset=${offset}`, { auth: true });

export const getBooking = (code: string) =>
	apiRequest<BookingDetail>(`/bookings/${encodeURIComponent(code)}`, { auth: true });

export const cancelBooking = (code: string, reason?: string) =>
	apiRequest<BookingDetail>(`/bookings/${encodeURIComponent(code)}/cancel`, {
		method: 'POST',
		body: { reason: reason || null },
		auth: true
	});

export interface Alternatives {
	date: string;
	timeSlot: { id: number; label: string };
	/** False when the date and slot have already passed. */
	slotOpen: boolean;
	/** Up to 5 other providers free in that date and slot, best rated first. */
	items: ServiceItem[];
}

export const rescheduleBooking = (code: string, date: string, timeSlotId: number) =>
	apiRequest<BookingDetail>(`/bookings/${encodeURIComponent(code)}/reschedule`, {
		method: 'POST',
		body: { date, timeSlotId },
		auth: true
	});

export const reviewBooking = (code: string, rating: number, comment: string) =>
	apiRequest<BookingDetail>(`/bookings/${encodeURIComponent(code)}/review`, {
		method: 'POST',
		body: { rating, comment },
		auth: true
	});

export const getAlternatives = (code: string) =>
	apiRequest<Alternatives>(`/bookings/${encodeURIComponent(code)}/alternatives`, { auth: true });

/** The provider couldn't take it (declined or no answer): other providers can be suggested. */
export const providerMissed = (b: Pick<Booking, 'status' | 'cancelCode'>) =>
	b.status === 'cancelled' && (b.cancelCode === 'declined' || b.cancelCode === 'no_response');

/** What the customer sees for each status. */
export function statusLabel(b: Pick<Booking, 'status' | 'cancelCode'>): string {
	switch (b.status) {
		case 'searching':
			return 'Waiting for provider';
		case 'accepted':
			return 'Confirmed';
		case 'in_progress':
			return 'In progress';
		case 'completed':
			return 'Completed';
		case 'cancelled':
			return b.cancelCode === 'declined'
				? 'Declined by provider'
				: b.cancelCode === 'no_response'
					? "Provider didn't respond"
					: 'Cancelled';
	}
}

export function paymentLabel(b: Pick<Booking, 'paymentMethod' | 'paymentStatus'>): string {
	if (b.paymentStatus === 'paid') return 'Paid';
	if (b.paymentStatus === 'collected') return 'Paid after service';
	if (b.paymentStatus === 'refunded') return 'Refunded';
	if (b.paymentMethod === 'pay_now') return 'Unpaid (online payment coming soon)';
	return 'Pay after service';
}

/** e.g. 'Tue, 15 Dec 2026' */
export const formatDate = (iso: string) =>
	new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	});

/** e.g. '10:15 AM' */
export const formatTime = (iso: string) =>
	new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/** e.g. '15 Dec, 10:15 AM' */
export const formatDateTime = (iso: string) =>
	new Date(iso).toLocaleString('en-IN', {
		day: 'numeric',
		month: 'short',
		hour: '2-digit',
		minute: '2-digit'
	});

/** 'tel:' link for an Indian mobile number. */
export const telLink = (phone: string) => `tel:+91${phone.replace(/\D/g, '').slice(-10)}`;

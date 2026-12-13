// Bookings are not saved to the API yet (next step); the draft and history live in memory.
import type { ServiceItem } from '#lib/api/catalogue.ts';

export type PaymentMethod = 'pay_now' | 'pay_after';

export interface BookingDraft {
	service: ServiceItem | null;
	/** Display text, e.g. 'Dec 14, 2026' */
	date: string;
	/** YYYY-MM-DD */
	dateIso: string;
	timeSlot: string;
	timeSlotId: number | null;
	locationType: 'Home' | 'Office' | 'Other';
	address: string;
	notes: string;
	paymentMethod: PaymentMethod;
}

export interface BookedOrder {
	id: string;
	service: ServiceItem;
	date: string;
	timeSlot: string;
	locationType: 'Home' | 'Office' | 'Other';
	address: string;
	notes: string;
	paymentMethod: PaymentMethod;
	paymentStatus: 'Paid' | 'Pay After Service';
	status: 'Confirmed' | 'Completed' | 'Cancelled';
	otp: string;
	bookedAt: string;
}

class BookingStore {
	draft = $state<BookingDraft>({
		service: null,
		date: '',
		dateIso: '',
		timeSlot: '',
		timeSlotId: null,
		locationType: 'Home',
		address: 'Mavoor Road, Kozhikode',
		notes: '',
		paymentMethod: 'pay_after'
	});

	history = $state<BookedOrder[]>([]);

	selectService(service: ServiceItem) {
		this.draft.service = service;
	}

	confirmBooking(): BookedOrder | null {
		if (!this.draft.service) return null;

		const newOrder: BookedOrder = {
			id: `KC-${Math.floor(1000 + Math.random() * 9000)}`,
			service: this.draft.service,
			date: this.draft.date,
			timeSlot: this.draft.timeSlot,
			locationType: this.draft.locationType,
			address: this.draft.address,
			notes: this.draft.notes,
			paymentMethod: this.draft.paymentMethod,
			paymentStatus: this.draft.paymentMethod === 'pay_now' ? 'Paid' : 'Pay After Service',
			status: 'Confirmed',
			otp: String(Math.floor(1000 + Math.random() * 9000)),
			bookedAt: new Date().toLocaleDateString('en-IN', {
				month: 'short',
				day: 'numeric',
				year: 'numeric'
			})
		};

		this.history = [newOrder, ...this.history];
		return newOrder;
	}
}

export const booking = new BookingStore();
// The booking being put together (service -> slot -> confirm) and how many
// upcoming bookings the customer has (for the dot on the History icon).
// Bookings themselves are saved by the API (src/lib/api/bookings.ts).
import type { ServiceItem } from '#lib/api/catalogue.ts';
import type { PaymentMethod } from '#lib/api/bookings.ts';
import { listBookings } from '#lib/api/bookings.ts';

export type { PaymentMethod };

export interface BookingDraft {
	service: ServiceItem | null;
	/** Display text, e.g. 'Dec 14, 2026' */
	date: string;
	/** YYYY-MM-DD */
	dateIso: string;
	timeSlot: string;
	timeSlotId: number | null;
	/** One of the customer's saved addresses. */
	addressId: string | null;
	/** Shown on the confirm page, e.g. 'Home: 12/A, Rose Villa, Nadakkavu' */
	addressText: string;
	notes: string;
	paymentMethod: PaymentMethod;
}

const EMPTY: BookingDraft = {
	service: null,
	date: '',
	dateIso: '',
	timeSlot: '',
	timeSlotId: null,
	addressId: null,
	addressText: '',
	notes: '',
	paymentMethod: 'pay_after'
};

class BookingStore {
	draft = $state<BookingDraft>({ ...EMPTY });

	/** Upcoming bookings (waiting, confirmed or in progress). */
	upcomingCount = $state(0);

	selectService(service: ServiceItem) {
		if (this.draft.service?.id !== service.id) {
			this.draft = { ...this.draft, service, timeSlotId: null, timeSlot: '' };
		} else {
			this.draft.service = service;
		}
	}

	/** After a booking is saved: start the next one fresh (keep the address). */
	reset() {
		this.draft = { ...EMPTY, addressId: this.draft.addressId, addressText: this.draft.addressText };
	}

	async refreshUpcoming() {
		try {
			this.upcomingCount = (await listBookings('upcoming', 1)).total;
		} catch {
			// not signed in or offline: keep the last value
		}
	}
}

export const booking = new BookingStore();

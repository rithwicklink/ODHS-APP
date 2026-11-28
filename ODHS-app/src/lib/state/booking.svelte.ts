import { servicesData, type ServiceItem } from '../../lib/data/services';

export type PaymentMethod = 'pay_now' | 'pay_after';

export interface BookingDraft {
	service: ServiceItem | null;
	date: string;
	timeSlot: string;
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
		timeSlot: '',
		locationType: 'Home',
		address: 'Mavoor Road, Kozhikode',
		notes: '',
		paymentMethod: 'pay_after'
	});

	// Pre-populated with sample history so /history has data immediately
	history = $state<BookedOrder[]>([
		{
			id: 'KC-8492',
			service: servicesData[0],
			date: 'Nov 18, 2026',
			timeSlot: '10:00 AM - 12:00 PM',
			locationType: 'Home',
			address: 'Nadakkavu, Kozhikode',
			notes: 'Outdoor unit is on the 2nd floor balcony.',
			paymentMethod: 'pay_now',
			paymentStatus: 'Paid',
			status: 'Completed',
			otp: '4821',
			bookedAt: 'Nov 17, 2026'
		}
	]);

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
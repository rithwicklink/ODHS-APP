import { simulateIncomingJob } from '@/api/client';
import { demoProfile, demoServices } from '@/data/seed';
import { netAmount, summarizeEarnings, toCustomerListing } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import type { Job } from '@/types/domain';

const store = () => usePartnerStore.getState();

function makeOffer(overrides: Partial<Job> = {}): Job {
	const job = simulateIncomingJob(demoProfile, demoServices)!;
	return { ...job, otp: '1234', paymentMethod: 'pay_after', paymentStatus: 'Pay After Service', ...overrides };
}

beforeEach(() => {
	store().signOut();
	store().signIn(demoProfile.phone, 'token');
	store().loadDemoAccount();
});

describe('job lifecycle', () => {
	it('ignores pings while offline', () => {
		store().receiveOffer(makeOffer());
		expect(store().incomingOffer).toBeNull();
	});

	it('ignores pings until the partner is verified', () => {
		store().updateProfile({ verificationStatus: 'pending' });
		store().setOnline(true);
		store().receiveOffer(makeOffer());
		expect(store().incomingOffer).toBeNull();
	});

	it('accepts an offer, starts it with the customer OTP and completes it', () => {
		store().setOnline(true);
		const offer = makeOffer();
		store().receiveOffer(offer);
		expect(store().incomingOffer?.id).toBe(offer.id);

		const accepted = store().acceptOffer();
		expect(accepted?.status).toBe('Accepted');
		expect(store().incomingOffer).toBeNull();

		expect(store().startJob(offer.id, '9999')).toBe('wrong-otp');
		expect(store().startJob(offer.id, '1234')).toBe('started');
		expect(store().jobs.find((j) => j.id === offer.id)?.status).toBe('InProgress');

		store().completeJob(offer.id, true);
		const done = store().jobs.find((j) => j.id === offer.id)!;
		expect(done.status).toBe('Completed');
		expect(done.paymentStatus).toBe('Collected');
		expect(done.completedAt).toBeDefined();
	});

	it('does not accept an expired offer', () => {
		store().setOnline(true);
		store().receiveOffer(makeOffer({ expiresAt: new Date(Date.now() - 1000).toISOString() }));
		expect(store().acceptOffer()).toBeNull();
		expect(store().incomingOffer).toBeNull();
	});

	it('drops the pending offer when going offline', () => {
		store().setOnline(true);
		store().receiveOffer(makeOffer());
		store().setOnline(false);
		expect(store().incomingOffer).toBeNull();
	});

	it('cannot complete a job that was never started', () => {
		store().setOnline(true);
		store().receiveOffer(makeOffer());
		const job = store().acceptOffer()!;
		store().completeJob(job.id, true);
		expect(store().jobs.find((j) => j.id === job.id)?.status).toBe('Accepted');
	});
});

describe('services', () => {
	it('adds, edits, pauses and removes a service', () => {
		const base = { ...demoServices[0], id: 'new-svc', name: 'Sofa Shampoo', price: 899 };
		store().upsertService(base);
		expect(store().services.some((s) => s.id === 'new-svc')).toBe(true);

		store().upsertService({ ...base, price: 999 });
		expect(store().services.filter((s) => s.id === 'new-svc')).toHaveLength(1);
		expect(store().services.find((s) => s.id === 'new-svc')?.price).toBe(999);

		store().toggleServiceActive('new-svc');
		expect(store().services.find((s) => s.id === 'new-svc')?.active).toBe(!base.active);

		store().removeService('new-svc');
		expect(store().services.some((s) => s.id === 'new-svc')).toBe(false);
	});

	it('projects to the customer catalogue ServiceItem shape', () => {
		const listing = toCustomerListing(demoServices[0], demoProfile);
		expect(listing).toMatchObject({
			id: demoServices[0].id,
			providerName: demoProfile.businessName,
			providerType: 'Agency',
			location: demoProfile.baseLocation,
			price: demoServices[0].price
		});
	});
});

describe('earnings', () => {
	it('applies the platform commission', () => {
		expect(netAmount({ amount: 1000 })).toBe(850);
	});

	it('summarises completed jobs and subtracts payouts', () => {
		const now = new Date();
		const job = (amount: number, daysAgo: number): Job => {
			const d = new Date(now);
			d.setDate(d.getDate() - daysAgo);
			return { ...makeOffer(), amount, status: 'Completed', completedAt: d.toISOString(), customerRating: 5 };
		};
		const summary = summarizeEarnings([job(1000, 0), job(2000, 2), job(500, 30)], [{ id: 'p', amount: 1000, date: now.toISOString(), status: 'Paid', reference: 'x' }], now);
		expect(summary.today).toBe(850);
		expect(summary.week).toBe(850 + 1700);
		expect(summary.lifetime).toBe(850 + 1700 + 425);
		expect(summary.withdrawable).toBe(850 + 1700 + 425 - 1000);
		expect(summary.last7Days).toHaveLength(7);
		expect(summary.avgRating).toBe(5);
	});
});

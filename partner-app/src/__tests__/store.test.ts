import { type JobOut, type PartnerMeOut, toJob, toProfile, toServices } from '@/api/client';
import { ApiError, apiRequest } from '@/api/http';
import { netAmount, summarizeEarnings, toCustomerListing, upcomingJobs } from '@/store/selectors';
import { openOffers, openRescheduleRequests, rescheduleKey, tabOf, usePartnerStore } from '@/store/usePartnerStore';
import type { Job } from '@/types/domain';
import { formatCountdown, slotStartMinutes } from '@/utils/format';

const store = () => usePartnerStore.getState();

function jobOut(overrides: Partial<JobOut> = {}): JobOut {
	return {
		code: 'KC-1001',
		status: 'searching',
		cancelCode: null,
		cancelReason: null,
		service: { id: 'pipe-leak-fix', name: 'Leaking Pipe & Tap Repair', category: 'Plumbing', categoryCode: 'plumbing' },
		scheduledDate: '2026-12-15',
		timeSlot: { id: 4, label: '02:00 PM - 04:00 PM', isExpress: false },
		notes: '',
		price: { amount: 249, visitingFee: 0, platformFee: 0, total: 249 },
		paymentMethod: 'pay_after',
		paymentStatus: 'pay_after_service',
		assignedMember: null,
		respondBy: '2026-12-14T10:15:00+05:30',
		createdAt: '2026-12-14T10:00:00+05:30',
		acceptedAt: null,
		startedAt: null,
		completedAt: null,
		cancelledAt: null,
		customer: { name: 'Asha', phone: null, address: null, locationType: 'home', locality: 'Nadakkavu' },
		partnerEarning: 211.65,
		startCodeAttemptsLeft: 5,
		pendingReschedule: null,
		...overrides
	};
}

const job = (overrides: Partial<Job> = {}): Job => ({ ...toJob(jobOut()), ...overrides });

const me: PartnerMeOut = {
	id: 'p-1',
	providerType: 'Agency',
	businessName: 'Malabar Deep Cleaners',
	ownerName: 'Suresh',
	phone: '7000000002',
	email: null,
	verificationStatus: 'verified',
	rejectionReason: null,
	city: 'Kozhikode',
	baseLocality: 'Mavoor Road',
	serviceAreas: ['Mavoor Road', 'Nadakkavu'],
	categories: ['Cleaning', 'Gardening'],
	staffCount: 5,
	experienceYears: null,
	rating: 4.8,
	ratingCount: 12,
	commissionRate: 0.15,
	offerTimeoutMinutes: 15,
	joinedAt: '2025-03-14T09:00:00Z',
	team: [{ id: 't-1', name: 'Suresh P.', phone: '7200000001', skill: 'Cleaning', active: true }],
	services: [
		{ id: 'deep-clean', name: 'Deep Clean', category: 'Cleaning', price: 2499, duration: '3 hrs', tag: null, description: 'x', inclusions: [], active: true, availableToday: true, rating: 4.9, reviews: 10 }
	]
};

beforeEach(() => {
	store().signOut();
});

describe('mapping API answers', () => {
	it('maps a new job, hiding the address until accepted', () => {
		const j = toJob(jobOut());
		expect(j).toMatchObject({
			id: 'KC-1001',
			status: 'Offered',
			category: 'Plumbing',
			customerName: 'Asha',
			customerPhone: null,
			address: null,
			locality: 'Nadakkavu',
			locationType: 'Home',
			amount: 249,
			earning: 211.65,
			paymentStatus: 'Pay After Service',
			respondBy: '2026-12-14T10:15:00+05:30'
		});
		expect(tabOf(j)).toBe('new');
	});

	it('maps statuses, Pay now (unpaid) and cancel reasons', () => {
		expect(toJob(jobOut({ status: 'in_progress' })).status).toBe('InProgress');
		expect(toJob(jobOut({ paymentMethod: 'pay_now', paymentStatus: 'pending' })).paymentStatus).toBe('Unpaid');
		const declined = toJob(jobOut({ status: 'cancelled', cancelCode: 'declined', cancelReason: 'Too far from me' }));
		expect(declined).toMatchObject({ status: 'Cancelled', cancelCode: 'declined', cancelReason: 'Too far from me' });
		expect(tabOf(declined)).toBe('cancelled');
	});

	it('maps the partner business, team and services', () => {
		const profile = toProfile(me);
		expect(profile).toMatchObject({ businessName: 'Malabar Deep Cleaners', providerType: 'Agency', baseLocation: 'Mavoor Road', staffCount: 5, offerTimeoutMinutes: 15 });
		expect(profile.categories).toEqual(['Cleaning']); // unknown categories are left out
		expect(profile.documents.every((d) => d.uploaded)).toBe(true); // verified
		expect(toServices(me)[0]).toMatchObject({ id: 'deep-clean', tag: '', category: 'Cleaning' });
		expect(toCustomerListing(toServices(me)[0], profile)).toMatchObject({ providerName: 'Malabar Deep Cleaners', location: 'Mavoor Road', price: 2499 });
	});
});

describe('store', () => {
	it('signs in to a partner account and out again', () => {
		store().setTokens('access', 'refresh');
		store().setAccount('partner', { profile: toProfile(me), services: toServices(me), team: me.team });
		expect(store().account).toBe('partner');
		expect(store().team).toHaveLength(1);
		store().signOut();
		expect(store()).toMatchObject({ accessToken: null, refreshToken: null, account: 'signed_out', profile: null, jobs: [] });
	});

	it('a signed-in account without a business is not_partner', () => {
		store().setTokens('access', 'refresh');
		store().setAccount('not_partner');
		expect(store()).toMatchObject({ account: 'not_partner', profile: null });
	});

	it('replaces one tab of jobs at a time', () => {
		store().setJobsForTab('new', [job({ id: 'KC-1' }), job({ id: 'KC-2' })]);
		store().setJobsForTab('upcoming', [job({ id: 'KC-3', status: 'Accepted' })]);
		// KC-1 was accepted elsewhere, KC-2 ran out: the new list no longer has them
		store().setJobsForTab('new', []);
		expect(store().jobs.map((j) => j.id)).toEqual(['KC-3']);
		// a job that moved tabs is not duplicated
		store().setJobsForTab('completed', [job({ id: 'KC-3', status: 'Completed' })]);
		expect(store().jobs.filter((j) => j.id === 'KC-3')).toHaveLength(1);
		expect(store().jobs[0].status).toBe('Completed');
	});

	it('upserts a single job', () => {
		store().upsertJob(job({ id: 'KC-9' }));
		store().upsertJob(job({ id: 'KC-9', status: 'Accepted' }));
		expect(store().jobs).toHaveLength(1);
		expect(store().jobs[0].status).toBe('Accepted');
	});

	it('open offers leave out expired ones, soonest deadline first', () => {
		const now = new Date('2026-12-14T10:05:00+05:30').getTime();
		const jobs = [
			job({ id: 'late', respondBy: '2026-12-14T10:14:00+05:30' }),
			job({ id: 'gone', respondBy: '2026-12-14T10:01:00+05:30' }),
			job({ id: 'soon', respondBy: '2026-12-14T10:06:00+05:30' }),
			job({ id: 'taken', status: 'Accepted' })
		];
		expect(openOffers(jobs, now).map((j) => j.id)).toEqual(['soon', 'late']);
	});

	it('upcoming jobs are ordered by date and slot time', () => {
		const jobs = [
			job({ id: 'b', status: 'Accepted', scheduledDate: '2026-12-15', timeSlot: '02:00 PM - 04:00 PM' }),
			job({ id: 'a', status: 'Accepted', scheduledDate: '2026-12-15', timeSlot: '11:00 AM - 01:00 PM' }),
			job({ id: 'c', status: 'InProgress', scheduledDate: '2026-12-14', timeSlot: '06:00 PM - 08:00 PM' })
		];
		expect(upcomingJobs(jobs).map((j) => j.id)).toEqual(['c', 'a', 'b']);
	});

	it('keeps on-device services editable', () => {
		const base = { ...toServices(me)[0], id: 'new-svc' };
		store().upsertService(base);
		store().upsertService({ ...base, price: 999 });
		expect(store().services.filter((s) => s.id === 'new-svc')).toEqual([{ ...base, price: 999 }]);
		store().toggleServiceActive('new-svc');
		expect(store().services[0].active).toBe(false);
		store().removeService('new-svc');
		expect(store().services).toHaveLength(0);
	});
});

describe('earnings', () => {
	it('uses the earning worked out by the server', () => {
		expect(netAmount({ earning: 211.65 })).toBe(211.65);
	});

	it('summarises completed jobs and subtracts payouts', () => {
		const now = new Date();
		const done = (earning: number, daysAgo: number) => {
			const d = new Date(now);
			d.setDate(d.getDate() - daysAgo);
			return job({ earning, status: 'Completed', completedAt: d.toISOString(), paymentStatus: 'Collected' });
		};
		const summary = summarizeEarnings([done(850, 0), done(1700, 2), done(425, 30)], [{ id: 'p', amount: 1000, date: now.toISOString(), status: 'Paid', reference: 'x' }], now);
		expect(summary.today).toBe(850);
		expect(summary.week).toBe(850 + 1700);
		expect(summary.lifetime).toBe(850 + 1700 + 425);
		expect(summary.withdrawable).toBe(850 + 1700 + 425 - 1000);
		expect(summary.completedTotal).toBe(3);
	});
});

describe('helpers', () => {
	it('sorts slot labels by start time', () => {
		expect(slotStartMinutes('Express (Within 60 mins)')).toBe(-1);
		expect(slotStartMinutes('09:00 AM - 11:00 AM')).toBe(540);
		expect(slotStartMinutes('12:00 PM - 02:00 PM')).toBe(720);
		expect(slotStartMinutes('02:00 PM - 04:00 PM')).toBe(840);
	});

	it('formats the countdown', () => {
		expect(formatCountdown(754.6)).toBe('12:34');
		expect(formatCountdown(-3)).toBe('0:00');
	});
});

describe('apiRequest', () => {
	const realFetch = globalThis.fetch;
	afterEach(() => {
		globalThis.fetch = realFetch;
	});

	const reply = (status: number, body?: unknown) =>
		Promise.resolve({ status, ok: status < 400, json: () => Promise.resolve(body) } as Response);

	it('renews an expired access token once and retries', async () => {
		store().setTokens('old-access', 'refresh-1');
		const calls: { url: string; auth?: string; body?: string }[] = [];
		globalThis.fetch = jest.fn((url: string, init: RequestInit) => {
			calls.push({ url, auth: (init.headers as Record<string, string>).Authorization, body: init.body as string });
			if (url.endsWith('/auth/refresh')) return reply(200, { accessToken: 'new-access', refreshToken: 'refresh-2' });
			return calls.length === 1 ? reply(401, { error: { code: 'invalid_token', message: 'expired' } }) : reply(200, { ok: true });
		}) as unknown as typeof fetch;

		await expect(apiRequest('/partner/me')).resolves.toEqual({ ok: true });
		expect(calls.map((c) => c.auth)).toEqual(['Bearer old-access', undefined, 'Bearer new-access']);
		expect(JSON.parse(calls[1].body!)).toEqual({ refreshToken: 'refresh-1' });
		expect(store()).toMatchObject({ accessToken: 'new-access', refreshToken: 'refresh-2' });
	});

	it('signs out when the session cannot be renewed', async () => {
		store().setTokens('old-access', 'refresh-1');
		store().setAccount('not_partner');
		globalThis.fetch = jest.fn(() => reply(401, { error: { code: 'invalid_token', message: 'x' } })) as unknown as typeof fetch;
		await expect(apiRequest('/partner/me')).rejects.toMatchObject({ code: 'session_expired' });
		expect(store().account).toBe('signed_out');
	});

	it('turns error answers into ApiError with the extra fields', async () => {
		store().setTokens('a', 'r');
		globalThis.fetch = jest.fn(() =>
			reply(422, { error: { code: 'start_code_invalid', message: 'Wrong code', attemptsLeft: 3 } })
		) as unknown as typeof fetch;
		const error = await apiRequest('/partner/jobs/KC-1/start', { method: 'POST', body: { code: '0000' } }).catch((e) => e);
		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({ status: 422, code: 'start_code_invalid', message: 'Wrong code', extra: { attemptsLeft: 3 } });
	});

	it('explains when the server cannot be reached', async () => {
		globalThis.fetch = jest.fn(() => Promise.reject(new TypeError('Network request failed'))) as unknown as typeof fetch;
		await expect(apiRequest('/partner/me')).rejects.toMatchObject({ code: 'network_error' });
	});
});

describe('time-change requests', () => {
	const pending = {
		fromDate: '2026-12-15',
		fromSlot: '02:00 PM - 04:00 PM',
		toDate: '2026-12-16',
		toSlot: '04:00 PM - 06:00 PM',
		requestedAt: '2026-12-14T10:00:00+05:30',
		respondBy: '2026-12-14T10:15:00+05:30'
	};
	const asked = () =>
		toJob(jobOut({ code: 'KC-2001', status: 'accepted', respondBy: null, acceptedAt: '2026-12-14T09:00:00+05:30', pendingReschedule: pending }));

	it('maps the pending request', () => {
		expect(asked().pendingReschedule).toEqual(pending);
		expect(tabOf(asked())).toBe('upcoming');
	});

	it('lists open requests until they run out', () => {
		const j = asked();
		expect(openRescheduleRequests([j], Date.parse('2026-12-14T10:10:00+05:30')).map((x) => x.id)).toEqual(['KC-2001']);
		expect(openRescheduleRequests([j], Date.parse('2026-12-14T10:15:00+05:30'))).toEqual([]);
		expect(openRescheduleRequests([job()], Date.parse('2026-12-14T10:10:00+05:30'))).toEqual([]);
	});

	it('"Decide later" hides one request and survives a refresh', () => {
		const j = asked();
		store().setJobsForTab('upcoming', [j]);
		store().dismissOffer(rescheduleKey(j));
		store().setJobsForTab('upcoming', [j]);
		expect(store().dismissedOffers).toEqual(['KC-2001@2026-12-14T10:00:00+05:30']);
		store().setJobsForTab('upcoming', []);
		expect(store().dismissedOffers).toEqual([]);
	});
});

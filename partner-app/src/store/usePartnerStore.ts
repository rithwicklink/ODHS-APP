import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Job, PartnerProfile, PartnerService, Payout, TeamMember } from '@/types/domain';

/**
 * signed_out  → welcome / sign-in screens
 * not_partner → signed in, but no partner business ("Registration coming soon")
 * partner     → `profile` is set (verified: workspace; pending/rejected: status screen)
 */
export type Account = 'signed_out' | 'not_partner' | 'partner';

/** Which list a job belongs to (same tabs as GET /v1/partner/jobs). */
export type JobTab = 'new' | 'upcoming' | 'completed' | 'cancelled';

export function tabOf(job: Pick<Job, 'status'>): JobTab {
	switch (job.status) {
		case 'Offered':
			return 'new';
		case 'Accepted':
		case 'InProgress':
			return 'upcoming';
		case 'Completed':
			return 'completed';
		default:
			return 'cancelled';
	}
}

interface PartnerState {
	// --- session (from the API) -------------------------------------------------
	accessToken: string | null;
	refreshToken: string | null;
	account: Account;
	profile: PartnerProfile | null;

	// --- jobs (from the API; cached so the app opens with the last known lists) ---
	jobs: Job[];
	/** New-job popups the partner closed with "Decide later" (still listed under Jobs → New). */
	dismissedOffers: string[];

	// --- not in the API yet: kept on this device only ------------------------------
	services: PartnerService[];
	team: TeamMember[];
	payouts: Payout[];

	// --- actions -------------------------------------------------------------------
	setTokens: (accessToken: string, refreshToken: string | null) => void;
	setAccount: (account: Exclude<Account, 'signed_out'>, data?: { profile: PartnerProfile; services: PartnerService[]; team: TeamMember[] }) => void;
	signOut: () => void;

	/** Replace one tab's jobs with a fresh list from the API. */
	setJobsForTab: (tab: JobTab, jobs: Job[]) => void;
	/** Insert or update one job (after accept, start, a detail refresh, ...). */
	upsertJob: (job: Job) => void;
	dismissOffer: (jobId: string) => void;

	updateProfile: (patch: Partial<PartnerProfile>) => void;
	upsertService: (service: PartnerService) => void;
	toggleServiceActive: (serviceId: string) => void;
	removeService: (serviceId: string) => void;
	addTeamMember: (member: TeamMember) => void;
	toggleTeamMember: (memberId: string) => void;
	addPayout: (payout: Payout) => void;
}

const signedOut = {
	accessToken: null,
	refreshToken: null,
	account: 'signed_out' as Account,
	profile: null,
	jobs: [] as Job[],
	dismissedOffers: [] as string[],
	services: [] as PartnerService[],
	team: [] as TeamMember[],
	payouts: [] as Payout[]
};

export const usePartnerStore = create<PartnerState>()(
	persist(
		(set, get) => ({
			...signedOut,

			setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),

			setAccount: (account, data) =>
				set(
					account === 'partner' && data
						? { account, profile: data.profile, services: data.services, team: data.team }
						: { account, profile: null, jobs: [], services: [], team: [] }
				),

			signOut: () => set({ ...signedOut }),

			setJobsForTab: (tab, fresh) => {
				const freshIds = new Set(fresh.map((j) => j.id));
				const kept = get().jobs.filter((j) => tabOf(j) !== tab && !freshIds.has(j.id));
				// ids are job codes, or `code@requestedAt` for time-change requests
				const jobOf = (id: string) => id.split('@')[0];
				const dismissed = get().dismissedOffers.filter((id) => kept.some((j) => j.id === jobOf(id)) || freshIds.has(jobOf(id)));
				set({ jobs: [...kept, ...fresh], dismissedOffers: dismissed });
			},

			upsertJob: (job) => {
				const jobs = get().jobs;
				set({ jobs: jobs.some((j) => j.id === job.id) ? jobs.map((j) => (j.id === job.id ? job : j)) : [...jobs, job] });
			},

			dismissOffer: (jobId) => set({ dismissedOffers: [...get().dismissedOffers, jobId] }),

			updateProfile: (patch) => {
				const { profile } = get();
				if (profile) set({ profile: { ...profile, ...patch } });
			},

			upsertService: (service) => {
				const exists = get().services.some((s) => s.id === service.id);
				set({
					services: exists ? get().services.map((s) => (s.id === service.id ? service : s)) : [...get().services, service]
				});
			},

			toggleServiceActive: (serviceId) =>
				set({ services: get().services.map((s) => (s.id === serviceId ? { ...s, active: !s.active } : s)) }),

			removeService: (serviceId) => set({ services: get().services.filter((s) => s.id !== serviceId) }),

			addTeamMember: (member) => set({ team: [...get().team, member] }),

			toggleTeamMember: (memberId) =>
				set({ team: get().team.map((m) => (m.id === memberId ? { ...m, active: !m.active } : m)) }),

			addPayout: (payout) => set({ payouts: [payout, ...get().payouts] })
		}),
		{
			name: 'need-partner',
			// v2: real sign-in. Data saved by the old demo version is dropped.
			version: 2,
			migrate: () => ({ ...signedOut }) as unknown as PartnerState,
			storage: createJSONStorage(() => AsyncStorage),
			partialize: ({ dismissedOffers: _dismissed, ...rest }) => rest
		}
	)
);

/** True once persisted state has been restored from AsyncStorage. */
export function useHydrated(): boolean {
	return useSyncExternalStore(
		(onChange) => usePartnerStore.persist.onFinishHydration(onChange),
		() => usePartnerStore.persist.hasHydrated()
	);
}

/** Key for hiding one time-change request ("Decide later"). */
export const rescheduleKey = (job: Job) => `${job.id}@${job.pendingReschedule?.requestedAt ?? ''}`;

/** Upcoming jobs whose customer asked for a new time that is still open, soonest deadline first. */
export function openRescheduleRequests(jobs: Job[], now = Date.now()): Job[] {
	return jobs
		.filter((j) => {
			const r = j.pendingReschedule;
			return j.status === 'Accepted' && r && (!r.respondBy || new Date(r.respondBy).getTime() > now);
		})
		.sort((a, b) => (a.pendingReschedule!.respondBy ?? '').localeCompare(b.pendingReschedule!.respondBy ?? ''));
}

/** New jobs that are still open, soonest deadline first. */
export function openOffers(jobs: Job[], now = Date.now()): Job[] {
	return jobs
		.filter((j) => j.status === 'Offered' && (!j.respondBy || new Date(j.respondBy).getTime() > now))
		.sort((a, b) => (a.respondBy ?? '').localeCompare(b.respondBy ?? ''));
}

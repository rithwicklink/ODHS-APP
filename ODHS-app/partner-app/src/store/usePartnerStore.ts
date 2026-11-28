import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { demoJobs, demoPayouts, demoProfile, demoServices, demoTeam } from '@/data/seed';
import type { Job, PartnerProfile, PartnerService, Payout, TeamMember } from '@/types/domain';

export type StartJobResult = 'started' | 'wrong-otp' | 'not-found';

interface PartnerState {
	// --- session -----------------------------------------------------------
	phone: string | null;
	token: string | null;
	/** Null until registration is submitted (or the demo account logs in). */
	profile: PartnerProfile | null;

	// --- operations --------------------------------------------------------
	isOnline: boolean;
	/** The live job ping currently on screen. Never persisted. */
	incomingOffer: Job | null;
	jobs: Job[];
	services: PartnerService[];
	team: TeamMember[];
	payouts: Payout[];

	// --- actions -----------------------------------------------------------
	signIn: (phone: string, token: string) => void;
	loadDemoAccount: () => void;
	completeRegistration: (profile: PartnerProfile, services: PartnerService[]) => void;
	updateProfile: (patch: Partial<PartnerProfile>) => void;
	signOut: () => void;

	setOnline: (online: boolean) => void;
	receiveOffer: (job: Job) => void;
	acceptOffer: () => Job | null;
	declineOffer: () => void;
	startJob: (jobId: string, otp: string) => StartJobResult;
	completeJob: (jobId: string, cashCollected: boolean) => void;
	cancelJob: (jobId: string) => void;
	assignJob: (jobId: string, memberId: string | undefined) => void;

	upsertService: (service: PartnerService) => void;
	toggleServiceActive: (serviceId: string) => void;
	removeService: (serviceId: string) => void;

	addTeamMember: (member: TeamMember) => void;
	toggleTeamMember: (memberId: string) => void;

	addPayout: (payout: Payout) => void;
}

const emptyOps = {
	isOnline: false,
	incomingOffer: null,
	jobs: [] as Job[],
	services: [] as PartnerService[],
	team: [] as TeamMember[],
	payouts: [] as Payout[]
};

const updateJob = (jobs: Job[], id: string, patch: Partial<Job>) => jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));

export const usePartnerStore = create<PartnerState>()(
	persist(
		(set, get) => ({
			phone: null,
			token: null,
			profile: null,
			...emptyOps,

			signIn: (phone, token) => set({ phone, token }),

			loadDemoAccount: () =>
				set({
					profile: demoProfile,
					jobs: demoJobs,
					services: demoServices,
					team: demoTeam,
					payouts: demoPayouts
				}),

			completeRegistration: (profile, services) => set({ ...emptyOps, profile, services }),

			updateProfile: (patch) => {
				const { profile } = get();
				if (profile) set({ profile: { ...profile, ...patch } });
			},

			signOut: () => set({ phone: null, token: null, profile: null, ...emptyOps }),

			setOnline: (online) => set({ isOnline: online, incomingOffer: online ? get().incomingOffer : null }),

			receiveOffer: (job) => {
				const { isOnline, incomingOffer, profile } = get();
				if (!isOnline || incomingOffer || profile?.verificationStatus !== 'verified') return;
				set({ incomingOffer: job });
			},

			acceptOffer: () => {
				const offer = get().incomingOffer;
				if (!offer) return null;
				if (offer.expiresAt && new Date(offer.expiresAt).getTime() < Date.now()) {
					set({ incomingOffer: null });
					return null;
				}
				const accepted: Job = { ...offer, status: 'Accepted', expiresAt: undefined };
				set({ incomingOffer: null, jobs: [accepted, ...get().jobs] });
				return accepted;
			},

			declineOffer: () => set({ incomingOffer: null }),

			startJob: (jobId, otp) => {
				const job = get().jobs.find((j) => j.id === jobId);
				if (!job || job.status !== 'Accepted') return 'not-found';
				if (job.otp !== otp.trim()) return 'wrong-otp';
				set({ jobs: updateJob(get().jobs, jobId, { status: 'InProgress', startedAt: new Date().toISOString() }) });
				return 'started';
			},

			completeJob: (jobId, cashCollected) => {
				const job = get().jobs.find((j) => j.id === jobId);
				if (!job || job.status !== 'InProgress') return;
				set({
					jobs: updateJob(get().jobs, jobId, {
						status: 'Completed',
						completedAt: new Date().toISOString(),
						paymentStatus: job.paymentMethod === 'pay_after' && cashCollected ? 'Collected' : job.paymentStatus
					})
				});
			},

			cancelJob: (jobId) => set({ jobs: updateJob(get().jobs, jobId, { status: 'Cancelled' }) }),

			assignJob: (jobId, memberId) => set({ jobs: updateJob(get().jobs, jobId, { assignedTo: memberId }) }),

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
			name: 'kozhicare-partner',
			version: 1,
			storage: createJSONStorage(() => AsyncStorage),
			// Live pings are ephemeral; partners always come back offline.
			partialize: ({ incomingOffer: _offer, isOnline: _online, ...rest }) => rest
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

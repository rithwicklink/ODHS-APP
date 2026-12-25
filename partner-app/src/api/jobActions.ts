import { partnerApi } from '@/api/client';
import { ApiError } from '@/api/http';
import { refreshJobs } from '@/hooks/useJobPings';
import { usePartnerStore } from '@/store/usePartnerStore';
import type { Job } from '@/types/domain';

/** Run a job action, save the updated job, and on "too late" style errors refresh the lists. */
async function act(run: () => Promise<Job>): Promise<Job> {
	try {
		const job = await run();
		usePartnerStore.getState().upsertJob(job);
		return job;
	} catch (e) {
		if (e instanceof ApiError && e.status === 409) {
			// e.g. offer_expired, job_cancelled: the job moved on; show the current lists
			await refreshJobs('new', 'upcoming', 'cancelled').catch(() => {});
		}
		throw e;
	}
}

export const acceptJob = (code: string, memberId?: string) => act(() => partnerApi.accept(code, memberId));
export const declineJob = (code: string, reason?: string) => act(() => partnerApi.decline(code, reason));
export const startJob = (code: string, startCode: string) => act(() => partnerApi.start(code, startCode));
export const completeJob = (code: string) => act(() => partnerApi.complete(code));
export const acceptReschedule = (code: string) => act(() => partnerApi.acceptReschedule(code));
export const declineReschedule = (code: string, reason?: string) => act(() => partnerApi.declineReschedule(code, reason));

/** Reasons offered when declining (free text is not needed on a phone). */
export const DECLINE_REASONS = ['Not available at that time', 'Too far from me', 'Fully booked', 'Other'] as const;

/** Reasons offered when keeping the original time. */
export const RESCHEDULE_DECLINE_REASONS = ['Not available at the new time', 'Fully booked then', 'Other'] as const;

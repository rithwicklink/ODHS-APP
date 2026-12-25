import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { partnerApi } from '@/api/client';
import { ApiError } from '@/api/http';
import { loadAccount } from '@/api/session';
import { type JobTab, rescheduleKey, tabOf, usePartnerStore } from '@/store/usePartnerStore';

/** How often the app asks the server for new bookings while it is open. */
export const POLL_SECONDS = 15;

/** Fetch one or more job lists from the API into the store. */
export async function refreshJobs(...tabs: JobTab[]): Promise<void> {
	const lists = await Promise.all(tabs.map((tab) => partnerApi.listJobs(tab)));
	const { setJobsForTab } = usePartnerStore.getState();
	tabs.forEach((tab, i) => setJobsForTab(tab, lists[i]));
}

/**
 * While the app is open (and in the foreground), checks for new bookings and
 * changes to upcoming jobs every 15 seconds. A new booking or a customer's
 * time-change request vibrates the phone and opens a popup (JobOfferModal).
 *
 * Push notifications (alerts while the app is closed) are a later step.
 */
export function useJobPings() {
	const seen = useRef<Set<string> | null>(null);

	const poll = useCallback(async () => {
		try {
			const upcomingBefore = usePartnerStore.getState().jobs.filter((j) => tabOf(j) === 'upcoming').map((j) => j.id);
			await refreshJobs('new', 'upcoming');
			const upcomingNow = new Set(usePartnerStore.getState().jobs.filter((j) => tabOf(j) === 'upcoming').map((j) => j.id));
			// an upcoming job left the list: completed, or cancelled by the customer or Need
			if (upcomingBefore.some((id) => !upcomingNow.has(id))) await refreshJobs('completed', 'cancelled');
			// new bookings and new time-change requests both buzz the phone
			const jobs = usePartnerStore.getState().jobs;
			const ids = new Set([
				...jobs.filter((j) => j.status === 'Offered').map((j) => j.id),
				...jobs.filter((j) => j.pendingReschedule).map(rescheduleKey)
			]);
			if (seen.current && [...ids].some((id) => !seen.current!.has(id))) {
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
			}
			seen.current = ids;
		} catch (e) {
			// Verification status changed (e.g. suspended): reload the account so the right screen shows
			if (e instanceof ApiError && (e.code === 'partner_not_verified' || e.code === 'not_a_partner')) {
				loadAccount().catch(() => {});
			}
			// Network errors: try again on the next tick
		}
	}, []);

	useEffect(() => {
		poll();
		refreshJobs('completed', 'cancelled').catch(() => {});
		loadAccount().catch(() => {});
		let timer: ReturnType<typeof setInterval> | null = setInterval(poll, POLL_SECONDS * 1000);
		const sub = AppState.addEventListener('change', (state) => {
			if (state === 'active') {
				poll();
				timer ??= setInterval(poll, POLL_SECONDS * 1000);
			} else if (timer) {
				clearInterval(timer);
				timer = null;
			}
		});
		return () => {
			if (timer) clearInterval(timer);
			sub.remove();
		};
	}, [poll]);
}

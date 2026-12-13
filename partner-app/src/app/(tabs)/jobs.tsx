import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { JobCard } from '@/components/JobCard';
import { Body, Button, EmptyState, Screen, Segmented, Subtitle, Title } from '@/components/ui';
import { refreshJobs } from '@/hooks/useJobPings';
import { upcomingJobs } from '@/store/selectors';
import { type JobTab, openOffers, tabOf, usePartnerStore } from '@/store/usePartnerStore';
import type { Job } from '@/types/domain';

const FILTERS = ['New', 'Upcoming', 'Completed', 'Cancelled'] as const;
type Filter = (typeof FILTERS)[number];
const TAB: Record<Filter, JobTab> = { New: 'new', Upcoming: 'upcoming', Completed: 'completed', Cancelled: 'cancelled' };

const EMPTY: Record<Filter, string> = {
	New: 'New bookings from customers appear here and pop up on screen. You have 15 minutes to accept each one.',
	Upcoming: 'Jobs you accept show up here until they are done.',
	Completed: 'Finished jobs and what you earned from them.',
	Cancelled: 'Jobs you declined, missed, or the customer cancelled.'
};

const byLatest = (key: 'completedAt' | 'cancelledAt') => (a: Job, b: Job) => (b[key] ?? '').localeCompare(a[key] ?? '');

export default function Jobs() {
	const jobs = usePartnerStore((s) => s.jobs);
	const [filter, setFilter] = useState<Filter>('New');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const reload = useCallback(async (...tabs: JobTab[]) => {
		setLoading(true);
		setError(null);
		try {
			await refreshJobs(...(tabs.length ? tabs : (['new', 'upcoming', 'completed', 'cancelled'] as JobTab[])));
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setLoading(false);
		}
	}, []);

	// fresh lists each time the tab is opened
	useFocusEffect(
		useCallback(() => {
			reload();
		}, [reload])
	);

	const choose = (next: Filter) => {
		setFilter(next);
		reload(TAB[next]);
	};

	const tab = TAB[filter];
	const list =
		tab === 'new'
			? openOffers(jobs)
			: tab === 'upcoming'
				? upcomingJobs(jobs)
				: jobs.filter((j) => tabOf(j) === tab).sort(byLatest(tab === 'completed' ? 'completedAt' : 'cancelledAt'));
	const newCount = openOffers(jobs).length;

	return (
		<Screen>
			<Title>Jobs</Title>
			<Subtitle>Accept new requests, start visits with the customer’s code, and mark them complete.</Subtitle>
			<Segmented options={FILTERS} value={filter} onChange={choose} />
			{newCount > 0 && filter !== 'New' ? (
				<Button title={`${newCount} new request${newCount > 1 ? 's' : ''} waiting`} variant="accent" icon="notifications-outline" onPress={() => choose('New')} />
			) : null}
			{error ? <Body muted size={13}>{error}</Body> : null}
			{list.length === 0 ? (
				<EmptyState icon="briefcase-outline" title={`No ${filter.toLowerCase()} jobs`} message={EMPTY[filter]} action={loading ? undefined : 'Refresh'} onAction={() => reload()} />
			) : (
				list.map((job) => <JobCard key={job.id} job={job} onPress={() => router.push(`/job/${job.id}`)} />)
			)}
		</Screen>
	);
}

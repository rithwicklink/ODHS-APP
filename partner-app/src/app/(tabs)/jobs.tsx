import { router } from 'expo-router';
import { useState } from 'react';

import { JobCard } from '@/components/JobCard';
import { EmptyState, Screen, Segmented, Subtitle, Title } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import type { Job } from '@/types/domain';

const FILTERS = ['Upcoming', 'Completed', 'Cancelled'] as const;
type Filter = (typeof FILTERS)[number];

const matches: Record<Filter, (j: Job) => boolean> = {
	Upcoming: (j) => j.status === 'Accepted' || j.status === 'InProgress',
	Completed: (j) => j.status === 'Completed',
	Cancelled: (j) => j.status === 'Cancelled'
};

export default function Jobs() {
	const jobs = usePartnerStore((s) => s.jobs);
	const team = usePartnerStore((s) => s.team);
	const [filter, setFilter] = useState<Filter>('Upcoming');
	const list = jobs.filter(matches[filter]).sort((a, b) => (filter === 'Upcoming' ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt)));

	return (
		<Screen>
			<Title>Jobs</Title>
			<Subtitle>Start visits with the customer’s OTP and mark them complete when done.</Subtitle>
			<Segmented options={FILTERS} value={filter} onChange={setFilter} />
			{list.length === 0 ? (
				<EmptyState icon="briefcase-outline" title={`No ${filter.toLowerCase()} jobs`} message="Accepted job requests from the Home tab show up here." />
			) : (
				list.map((job) => (
					<JobCard key={job.id} job={job} assigneeName={team.find((m) => m.id === job.assignedTo)?.name} onPress={() => router.push(`/job/${job.id}`)} />
				))
			)}
		</Screen>
	);
}

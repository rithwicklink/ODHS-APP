import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { Badge, Card, CategoryIcon, type IconName, Row } from '@/components/ui';
import { usePalette } from '@/theme';
import type { Job } from '@/types/domain';
import { formatINR, formatJobDate } from '@/utils/format';

type Tone = 'neutral' | 'accent' | 'success' | 'danger' | 'info';

/** Badge text and colour for a job, including why it was cancelled. */
export function jobBadge(job: Pick<Job, 'status' | 'cancelCode'> & { pendingReschedule?: Job['pendingReschedule'] }): {
	label: string;
	tone: Tone;
} {
	if (job.status === 'Accepted' && job.pendingReschedule) return { label: 'New time asked', tone: 'accent' };
	switch (job.status) {
		case 'Offered':
			return { label: 'New request', tone: 'accent' };
		case 'Accepted':
			return { label: 'Upcoming', tone: 'info' };
		case 'InProgress':
			return { label: 'In progress', tone: 'accent' };
		case 'Completed':
			return { label: 'Completed', tone: 'success' };
		default:
			switch (job.cancelCode) {
				case 'declined':
					return { label: 'Declined by you', tone: 'neutral' };
				case 'no_response':
					return { label: 'Missed (no answer)', tone: 'danger' };
				case 'customer':
					return { label: 'Cancelled by customer', tone: 'danger' };
				default:
					return { label: 'Cancelled', tone: 'danger' };
			}
	}
}

export function JobCard({ job, onPress }: { job: Job; onPress?: () => void }) {
	const c = usePalette();
	const badge = jobBadge(job);
	return (
		<Card onPress={onPress} style={{ gap: 12 }}>
			<Row gap={12}>
				<CategoryIcon category={job.category} />
				<View style={{ flex: 1 }}>
					<Text numberOfLines={1} style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>
						{job.serviceName}
					</Text>
					<Text style={{ color: c.textMuted, fontSize: 12, fontWeight: '600', marginTop: 2 }}>
						{job.id} · {job.customerName}
					</Text>
				</View>
				<Badge label={badge.label} tone={badge.tone} />
			</Row>
			<Row gap={14} style={{ flexWrap: 'wrap' }}>
				<Meta icon="calendar-outline" text={formatJobDate(job.scheduledDate)} />
				<Meta icon="time-outline" text={job.timeSlot} />
			</Row>
			<Row style={{ justifyContent: 'space-between' }}>
				<Meta icon="location-outline" text={job.locality ?? job.locationType} />
				<Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>{formatINR(job.status === 'Completed' ? job.earning : job.amount)}</Text>
			</Row>
			{job.assignedTo ? <Meta icon="person-outline" text={`Assigned to ${job.assignedTo}`} /> : null}
		</Card>
	);
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
	const c = usePalette();
	return (
		<Row gap={5} style={{ flexShrink: 1 }}>
			<Ionicons name={icon} size={14} color={c.textMuted} />
			<Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, fontWeight: '600', flexShrink: 1 }}>
				{text}
			</Text>
		</Row>
	);
}

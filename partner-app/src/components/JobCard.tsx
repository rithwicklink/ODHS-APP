import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { Badge, Card, CategoryIcon, type IconName, Row } from '@/components/ui';
import { netAmount } from '@/store/selectors';
import { usePalette } from '@/theme';
import type { Job, JobStatus } from '@/types/domain';
import { formatINR } from '@/utils/format';

export const statusTone: Record<JobStatus, 'neutral' | 'accent' | 'success' | 'danger' | 'info'> = {
	Offered: 'accent',
	Accepted: 'info',
	InProgress: 'accent',
	Completed: 'success',
	Cancelled: 'danger',
	Declined: 'neutral'
};

export const statusLabel: Record<JobStatus, string> = {
	Offered: 'New',
	Accepted: 'Upcoming',
	InProgress: 'In progress',
	Completed: 'Completed',
	Cancelled: 'Cancelled',
	Declined: 'Declined'
};

export function JobCard({ job, onPress, assigneeName }: { job: Job; onPress?: () => void; assigneeName?: string }) {
	const c = usePalette();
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
				<Badge label={statusLabel[job.status]} tone={statusTone[job.status]} />
			</Row>
			<Row gap={14} style={{ flexWrap: 'wrap' }}>
				<Meta icon="calendar-outline" text={job.date} />
				<Meta icon="time-outline" text={job.timeSlot} />
			</Row>
			<Row style={{ justifyContent: 'space-between' }}>
				<Meta icon="location-outline" text={`${job.address.split(',')[0]} · ${job.distanceKm} km`} />
				<Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>{formatINR(job.status === 'Completed' ? netAmount(job) : job.amount)}</Text>
			</Row>
			{assigneeName ? <Meta icon="person-outline" text={`Assigned to ${assigneeName}`} /> : null}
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

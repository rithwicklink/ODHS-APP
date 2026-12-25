// The story of one booking, oldest first: status changes plus time changes.
import { formatDate, type BookingDetail } from '#lib/api/bookings.ts';

export type Tone = 'neutral' | 'good' | 'bad' | 'warn';

export interface TimelineItem {
	at: string;
	title: string;
	detail: string | null;
	tone: Tone;
}

const when = (date: string, slot: string) => `${formatDate(date)}, ${slot}`;

export function bookingTimeline(b: BookingDetail): TimelineItem[] {
	const items: TimelineItem[] = [];
	for (const e of b.events) {
		switch (e.status) {
			case 'searching':
				items.push({ at: e.at, title: 'Booked', detail: `Sent to ${b.provider.name} to accept`, tone: 'neutral' });
				break;
			case 'accepted':
				items.push({
					at: e.at,
					title: `Accepted by ${b.provider.name}`,
					detail: b.assignedMember ? `${b.assignedMember} will come` : null,
					tone: 'good'
				});
				break;
			case 'in_progress':
				items.push({ at: e.at, title: 'Job started', detail: 'The professional entered your start code', tone: 'neutral' });
				break;
			case 'completed':
				items.push({ at: e.at, title: 'Job completed', detail: null, tone: 'good' });
				break;
			case 'cancelled': {
				const title =
					e.actor === 'customer'
						? 'You cancelled'
						: e.actor === 'partner'
							? `${b.provider.name} couldn't take it`
							: e.actor === 'system'
								? `${b.provider.name} didn't respond in time`
								: 'Cancelled by Need';
				items.push({ at: e.at, title, detail: e.note, tone: 'bad' });
				break;
			}
		}
	}
	for (const r of b.reschedules) {
		const to = when(r.toDate, r.toSlot);
		if (r.status === 'applied') {
			items.push({ at: r.requestedAt, title: 'Time changed', detail: `Moved to ${to}`, tone: 'neutral' });
			continue;
		}
		items.push({ at: r.requestedAt, title: 'You asked for a new time', detail: to, tone: 'neutral' });
		if (r.respondedAt) {
			const answer: Record<string, [string, Tone]> = {
				accepted: [`${b.provider.name} accepted the new time`, 'good'],
				declined: [`${b.provider.name} kept the original time`, 'warn'],
				expired: ['No answer, so the original time stays', 'warn'],
				withdrawn: ['Time change closed', 'neutral']
			};
			const [title, tone] = answer[r.status] ?? ['Time change closed', 'neutral'];
			items.push({
				at: r.respondedAt,
				title,
				detail: r.status === 'declined' ? r.reason : r.status === 'accepted' ? `Now ${to}` : null,
				tone
			});
		}
	}
	return items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

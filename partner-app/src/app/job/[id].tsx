import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { partnerApi } from '@/api/client';
import { ApiError } from '@/api/http';
import {
	acceptJob,
	acceptReschedule,
	completeJob,
	DECLINE_REASONS,
	declineJob,
	declineReschedule,
	RESCHEDULE_DECLINE_REASONS,
	startJob
} from '@/api/jobActions';
import { jobBadge } from '@/components/JobCard';
import { Badge, Body, Button, Card, CategoryIcon, Chip, EmptyState, InfoRow, Label, OtpInput, Row, Screen } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import type { Job } from '@/types/domain';
import { confirmAsync, showMessage } from '@/utils/dialog';
import { formatINR, formatJobDate, formatPhone, formatTime } from '@/utils/format';

const PAYMENT_TEXT: Record<Job['paymentStatus'], string> = {
	Unpaid: 'Pay now chosen, not paid yet (online payment coming soon). Collect after service.',
	Paid: 'Paid online',
	'Pay After Service': 'Collect after service (cash or UPI)',
	Collected: 'Collected after service',
	Refunded: 'Refunded to the customer'
};

export default function JobDetail() {
	const c = usePalette();
	const { id } = useLocalSearchParams<{ id: string }>();
	const job = usePartnerStore((s) => s.jobs.find((j) => j.id === id));
	const [loading, setLoading] = useState(!job);
	const [loadError, setLoadError] = useState<string | null>(null);

	// always show the latest from the server (the customer may have cancelled)
	useEffect(() => {
		let live = true;
		partnerApi
			.getJob(id)
			.then((fresh) => live && usePartnerStore.getState().upsertJob(fresh))
			.catch((e) => live && setLoadError((e as Error).message))
			.finally(() => live && setLoading(false));
		return () => {
			live = false;
		};
	}, [id]);

	if (!job) {
		return (
			<Screen edges={[]}>
				<EmptyState
					icon={loading ? 'hourglass-outline' : 'alert-circle-outline'}
					title={loading ? 'Loading…' : 'Job not found'}
					message={loading ? '' : (loadError ?? 'It may have been removed.')}
					action="Back to jobs"
					onAction={() => router.back()}
				/>
			</Screen>
		);
	}

	const badge = jobBadge(job);
	const revealed = job.status === 'Accepted' || job.status === 'InProgress';
	const call = () => job.customerPhone && Linking.openURL(`tel:+91${job.customerPhone}`);
	const navigate = () =>
		job.address && Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.address)}`);

	return (
		<Screen edges={['bottom']}>
			<Card style={{ gap: space.md }}>
				<Row style={{ justifyContent: 'space-between' }}>
					<Label>Booking {job.id}</Label>
					<Badge label={badge.label} tone={badge.tone} />
				</Row>
				<Row gap={14}>
					<CategoryIcon category={job.category} size={52} />
					<View style={{ flex: 1 }}>
						<Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{job.serviceName}</Text>
						<Body muted size={13}>
							{job.category} · {job.locality ?? job.locationType}
						</Body>
					</View>
				</Row>
				<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
					<InfoRow icon="calendar-outline" label="When" value={`${formatJobDate(job.scheduledDate)} · ${job.timeSlot}`} />
					<InfoRow
						icon="location-outline"
						label={`Address (${job.locationType})`}
						value={job.address ?? `${job.locality ?? ''} — full address after you accept`}
					/>
					{job.notes ? <InfoRow icon="document-text-outline" label="Customer note" value={job.notes} /> : null}
					<InfoRow icon="wallet-outline" label="Payment" value={`${formatINR(job.amount)} · ${PAYMENT_TEXT[job.paymentStatus]}`} />
					{job.assignedTo ? <InfoRow icon="people-outline" label="Team member" value={job.assignedTo} /> : null}
					{job.startedAt ? <InfoRow icon="play-outline" label="Started" value={formatTime(job.startedAt)} /> : null}
					{job.completedAt ? <InfoRow icon="checkmark-done-outline" label="Completed" value={formatTime(job.completedAt)} /> : null}
					{job.cancelReason ? <InfoRow icon="chatbox-ellipses-outline" label="Reason" value={job.cancelReason} /> : null}
				</View>
			</Card>

			<Card style={{ gap: space.md }}>
				<Row gap={12}>
					<View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
						<Ionicons name="person" size={20} color={c.accentStrong} />
					</View>
					<View style={{ flex: 1 }}>
						<Body bold>{job.customerName}</Body>
						<Body muted size={12}>{job.customerPhone ? formatPhone(job.customerPhone) : 'Phone number shown after you accept'}</Body>
					</View>
				</Row>
				{revealed ? (
					<Row gap={space.md}>
						<Button title="Call" icon="call-outline" variant="outline" onPress={call} style={{ flex: 1, minHeight: 44 }} />
						<Button title="Navigate" icon="navigate-outline" variant="outline" onPress={navigate} style={{ flex: 1, minHeight: 44 }} />
					</Row>
				) : null}
			</Card>

			{job.status === 'Offered' ? <RespondCard job={job} /> : null}
			{job.status === 'Accepted' && job.pendingReschedule ? <RescheduleCard key={job.pendingReschedule.requestedAt} job={job} /> : null}
			{job.status === 'Accepted' ? <StartCard job={job} /> : null}
			{job.status === 'InProgress' ? <FinishCard job={job} /> : null}

			{job.status === 'Completed' ? (
				<Card style={{ gap: space.sm, backgroundColor: c.successSoft, borderColor: 'transparent' }}>
					<Row gap={8}>
						<Ionicons name="checkmark-circle" size={22} color={c.success} />
						<Body bold size={16}>Job completed</Body>
					</Row>
					<Row style={{ justifyContent: 'space-between' }}>
						<Body muted>Job value</Body>
						<Body bold>{formatINR(job.amount)}</Body>
					</Row>
					<Row style={{ justifyContent: 'space-between' }}>
						<Body muted>Need commission</Body>
						<Body bold>−{formatINR(job.amount - job.earning)}</Body>
					</Row>
					<Row style={{ justifyContent: 'space-between' }}>
						<Body bold>You earn</Body>
						<Body bold size={16}>{formatINR(job.earning)}</Body>
					</Row>
				</Card>
			) : null}
		</Screen>
	);
}

/** New request: accept (agencies can pick a team member) or decline. */
function RespondCard({ job }: { job: Job }) {
	const c = usePalette();
	const isAgency = usePartnerStore((s) => s.profile?.providerType === 'Agency');
	const allTeam = usePartnerStore((s) => s.team);
	const team = allTeam.filter((m) => m.active);
	const [memberId, setMemberId] = useState<string | undefined>();
	const [declining, setDeclining] = useState(false);
	const [reason, setReason] = useState<string>(DECLINE_REASONS[0]);
	const [busy, setBusy] = useState(false);

	const run = async (action: () => Promise<unknown>) => {
		setBusy(true);
		try {
			await action();
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
		} catch (e) {
			showMessage('Could not update the job', (e as Error).message);
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card style={{ gap: space.md }}>
			<Body bold size={16}>New request</Body>
			{job.respondBy ? (
				<Body muted size={13}>
					Answer by {formatTime(job.respondBy)}, or the booking is cancelled. You earn {formatINR(job.earning)}.
				</Body>
			) : null}
			{declining ? (
				<>
					<Label>Why are you declining?</Label>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
						{DECLINE_REASONS.map((r) => (
							<Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
						))}
					</View>
					<Row gap={space.md}>
						<Button title="Back" variant="outline" onPress={() => setDeclining(false)} style={{ flex: 1 }} />
						<Button title="Decline job" variant="danger" loading={busy} onPress={() => run(() => declineJob(job.id, reason))} style={{ flex: 2 }} />
					</Row>
				</>
			) : (
				<>
					{isAgency && team.length > 0 ? (
						<View style={{ gap: space.sm }}>
							<Label>Send a team member (optional)</Label>
							<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
								{team.map((m) => (
									<Chip key={m.id} label={m.name} icon="person-outline" selected={memberId === m.id} onPress={() => setMemberId(memberId === m.id ? undefined : m.id)} />
								))}
							</View>
						</View>
					) : null}
					<Row gap={space.md}>
						<Button title="Decline" variant="outline" onPress={() => setDeclining(true)} disabled={busy} style={{ flex: 1 }} />
						<Button title="Accept job" variant="accent" icon="checkmark" loading={busy} onPress={() => run(() => acceptJob(job.id, memberId))} style={{ flex: 2 }} />
					</Row>
				</>
			)}
			<Text style={{ color: c.textMuted, fontSize: 11 }}>The customer’s address and phone number appear once you accept.</Text>
		</Card>
	);
}

/** The customer asked for a new time: accept it, or keep the original time. */
function RescheduleCard({ job }: { job: Job }) {
	const c = usePalette();
	const request = job.pendingReschedule!;
	const [declining, setDeclining] = useState(false);
	const [reason, setReason] = useState<string>(RESCHEDULE_DECLINE_REASONS[0]);
	const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
	const [error, setError] = useState<string | null>(null);

	const run = async (kind: 'accept' | 'decline') => {
		setBusy(kind);
		setError(null);
		try {
			if (kind === 'accept') await acceptReschedule(job.id);
			else await declineReschedule(job.id, reason);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(null);
		}
	};

	return (
		<Card style={{ gap: space.md, borderColor: c.accent }}>
			<Body bold size={16}>Customer asked for a new time</Body>
			<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
				<InfoRow icon="close-circle-outline" label="Booked for" value={`${formatJobDate(request.fromDate)} · ${request.fromSlot}`} />
				<InfoRow icon="calendar-outline" label="New time" value={`${formatJobDate(request.toDate)} · ${request.toSlot}`} />
			</View>
			{declining ? (
				<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
					{RESCHEDULE_DECLINE_REASONS.map((r) => (
						<Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
					))}
				</View>
			) : null}
			{error ? <Text style={{ color: c.danger, fontSize: 12, fontWeight: '600' }}>{error}</Text> : null}
			{declining ? (
				<Row gap={space.md}>
					<Button title="Back" variant="outline" onPress={() => setDeclining(false)} disabled={busy !== null} style={{ flex: 1 }} />
					<Button title="Keep original time" variant="danger" onPress={() => run('decline')} loading={busy === 'decline'} disabled={busy !== null} style={{ flex: 2 }} />
				</Row>
			) : (
				<Row gap={space.md}>
					<Button title="Keep old time" variant="outline" onPress={() => setDeclining(true)} disabled={busy !== null} style={{ flex: 1 }} />
					<Button title="Accept new time" variant="accent" icon="checkmark" onPress={() => run('accept')} loading={busy === 'accept'} disabled={busy !== null} style={{ flex: 1.3 }} />
				</Row>
			)}
			{request.respondBy ? (
				<Text style={{ color: c.textMuted, fontSize: 11 }}>
					Answer by {formatTime(request.respondBy)}. No answer keeps the original time.
				</Text>
			) : null}
		</Card>
	);
}

/** Accepted: start the visit with the customer's 4-digit code (checked by the server). */
function StartCard({ job }: { job: Job }) {
	const c = usePalette();
	const [code, setCode] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const locked = job.startCodeAttemptsLeft <= 0;

	const start = async () => {
		setBusy(true);
		setError(null);
		try {
			await startJob(job.id, code);
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
		} catch (e) {
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
			if (e instanceof ApiError && e.code === 'start_code_invalid') {
				const left = Number(e.extra.attemptsLeft ?? 0);
				usePartnerStore.getState().upsertJob({ ...job, startCodeAttemptsLeft: left });
				setError(`That code doesn’t match. ${left} ${left === 1 ? 'try' : 'tries'} left. Ask the customer to check My Bookings.`);
			} else {
				setError((e as Error).message);
			}
			setCode('');
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card style={{ gap: space.md }}>
			<Body bold size={16}>Start the visit</Body>
			{locked ? (
				<Body muted size={13}>Too many wrong codes. Call Need partner support to start this job.</Body>
			) : (
				<>
					<Body muted size={13}>Ask the customer for the 4-digit start code shown in their Need booking.</Body>
					<OtpInput value={code} onChange={(v) => { setCode(v); setError(null); }} autoFocus={false} />
					{error ? <Text style={{ color: c.danger, fontSize: 12, fontWeight: '600' }}>{error}</Text> : null}
					<Button title="Verify code & start job" icon="play" variant="accent" onPress={start} loading={busy} disabled={code.length !== 4} />
				</>
			)}
			<Text style={{ color: c.textMuted, fontSize: 11 }}>Can’t make it? Call Need partner support to cancel; the customer is told at once.</Text>
		</Card>
	);
}

/** In progress: mark complete (Pay after service is then recorded as collected). */
function FinishCard({ job }: { job: Job }) {
	const [busy, setBusy] = useState(false);
	const collect = job.paymentStatus !== 'Paid';

	const finish = async () => {
		const ok = await confirmAsync(
			'Mark this job complete?',
			collect ? `Confirm you collected ${formatINR(job.amount)} from the customer.` : 'The customer paid online.',
			'Complete job'
		);
		if (!ok) return;
		setBusy(true);
		try {
			await completeJob(job.id);
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
		} catch (e) {
			showMessage('Could not complete the job', (e as Error).message);
		} finally {
			setBusy(false);
		}
	};

	return (
		<Card style={{ gap: space.md }}>
			<Body bold size={16}>Finish the visit</Body>
			<Body muted size={13}>
				{collect
					? `Collect ${formatINR(job.amount)} from the customer (cash or UPI). The Need commission is settled from your payouts.`
					: 'The customer has already paid online. Nothing to collect.'}
			</Body>
			<Button title="Mark job complete" icon="checkmark-done" onPress={finish} loading={busy} />
		</Card>
	);
}

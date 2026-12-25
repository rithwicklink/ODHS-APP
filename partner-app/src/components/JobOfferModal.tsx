import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';

import { acceptJob, acceptReschedule, DECLINE_REASONS, declineJob, declineReschedule, RESCHEDULE_DECLINE_REASONS } from '@/api/jobActions';
import { Badge, Body, Button, CategoryIcon, Chip, InfoRow, Label, Row } from '@/components/ui';
import { openOffers, openRescheduleRequests, rescheduleKey, usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import type { Job } from '@/types/domain';
import { formatCountdown, formatINR, formatJobDate, formatTime } from '@/utils/format';

/**
 * Full-screen "new job request" popup, shown above every tab while a booking is
 * waiting for this partner. Counts down to the real deadline from the server
 * (15 minutes, or until the slot starts). "Decide later" hides it; the request
 * stays under Jobs → New until it is accepted, declined or runs out.
 */
export function JobOfferModal() {
	const jobs = usePartnerStore((s) => s.jobs);
	const dismissed = usePartnerStore((s) => s.dismissedOffers);
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(id);
	}, []);

	const offer = openOffers(jobs, now).find((j) => !dismissed.includes(j.id));
	// key: a fresh form (no half-chosen decline reason) for every request
	if (offer) return <OfferSheet key={offer.id} offer={offer} now={now} />;
	const change = openRescheduleRequests(jobs, now).find((j) => !dismissed.includes(rescheduleKey(j)));
	if (change) return <RescheduleSheet key={rescheduleKey(change)} job={change} now={now} />;
	return null;
}

/** The customer asked to move an accepted job: accept the new time, or keep the original one. */
function RescheduleSheet({ job, now }: { job: Job; now: number }) {
	const c = usePalette();
	const dismissOffer = usePartnerStore((s) => s.dismissOffer);
	const request = job.pendingReschedule!;
	const [step, setStep] = useState<'ask' | 'decline'>('ask');
	const [reason, setReason] = useState<string>(RESCHEDULE_DECLINE_REASONS[0]);
	const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
	const [error, setError] = useState<string | null>(null);

	const secondsLeft = request.respondBy ? Math.max(0, (new Date(request.respondBy).getTime() - now) / 1000) : 0;
	const urgent = secondsLeft <= 120;
	const hide = () => dismissOffer(rescheduleKey(job));

	const run = async (kind: 'accept' | 'decline') => {
		setBusy(kind);
		setError(null);
		try {
			if (kind === 'accept') {
				await acceptReschedule(job.id);
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
			} else {
				await declineReschedule(job.id, reason);
			}
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(null);
		}
	};

	return (
		<Modal visible transparent animationType="slide" onRequestClose={hide}>
			<View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
				<View
					accessibilityLabel="Time change request"
					style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, paddingBottom: 40, gap: space.md }}
				>
					<Row style={{ justifyContent: 'space-between' }}>
						<Badge label="New time asked" tone="accent" />
						{request.respondBy ? (
							<Row gap={6}>
								<Ionicons name="timer-outline" size={16} color={urgent ? c.danger : c.textMuted} />
								<Text style={{ color: urgent ? c.danger : c.textMuted, fontWeight: '800' }}>{formatCountdown(secondsLeft)} left</Text>
							</Row>
						) : null}
					</Row>

					<Row gap={14}>
						<CategoryIcon category={job.category} size={52} />
						<View style={{ flex: 1 }}>
							<Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{job.serviceName}</Text>
							<Text style={{ color: c.textMuted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>
								{job.id} · {job.customerName} wants to change the time
							</Text>
						</View>
					</Row>

					<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
						<InfoRow icon="close-circle-outline" label="Booked for" value={`${formatJobDate(request.fromDate)} · ${request.fromSlot}`} />
						<InfoRow icon="calendar-outline" label="New time" value={`${formatJobDate(request.toDate)} · ${request.toSlot}`} />
						{job.locality ? <InfoRow icon="location-outline" label="Area" value={job.locality} /> : null}
					</View>

					{step === 'ask' ? (
						<>
							{error ? <Text style={{ color: c.danger, fontWeight: '600' }}>{error}</Text> : null}
							<Row gap={space.md}>
								<Button title="Keep old time" variant="outline" onPress={() => setStep('decline')} disabled={busy !== null} style={{ flex: 1 }} />
								<Button title="Accept new time" variant="accent" icon="checkmark" onPress={() => run('accept')} loading={busy === 'accept'} disabled={busy !== null} style={{ flex: 1.3 }} />
							</Row>
							<Button title="Decide later" variant="ghost" onPress={hide} />
							{request.respondBy ? (
								<Body muted size={11}>
									If you don’t answer by {formatTime(request.respondBy)}, the job stays at the original time.
								</Body>
							) : null}
						</>
					) : (
						<>
							<Label>Why can’t you take the new time?</Label>
							<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
								{RESCHEDULE_DECLINE_REASONS.map((r) => (
									<Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
								))}
							</View>
							{error ? <Text style={{ color: c.danger, fontWeight: '600' }}>{error}</Text> : null}
							<Row gap={space.md}>
								<Button title="Back" variant="outline" onPress={() => setStep('ask')} disabled={busy !== null} style={{ flex: 1 }} />
								<Button title="Keep original time" variant="danger" onPress={() => run('decline')} loading={busy === 'decline'} disabled={busy !== null} style={{ flex: 2 }} />
							</Row>
						</>
					)}
				</View>
			</View>
		</Modal>
	);
}

function OfferSheet({ offer, now }: { offer: Job; now: number }) {
	const c = usePalette();
	const timeout = usePartnerStore((s) => (s.profile?.offerTimeoutMinutes ?? 15) * 60);
	const isAgency = usePartnerStore((s) => s.profile?.providerType === 'Agency');
	const allTeam = usePartnerStore((s) => s.team);
	const team = allTeam.filter((m) => m.active);
	const dismissOffer = usePartnerStore((s) => s.dismissOffer);

	const [step, setStep] = useState<'offer' | 'decline'>('offer');
	const [memberId, setMemberId] = useState<string | undefined>();
	const [reason, setReason] = useState<string>(DECLINE_REASONS[0]);
	const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
	const [error, setError] = useState<string | null>(null);

	const secondsLeft = offer.respondBy ? Math.max(0, (new Date(offer.respondBy).getTime() - now) / 1000) : timeout;
	const urgent = secondsLeft <= 120;

	const accept = async () => {
		setBusy('accept');
		setError(null);
		try {
			const job = await acceptJob(offer.id, memberId);
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
			router.push(`/job/${job.id}`);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(null);
		}
	};

	const decline = async () => {
		setBusy('decline');
		setError(null);
		try {
			await declineJob(offer.id, reason);
		} catch (e) {
			setError((e as Error).message);
		} finally {
			setBusy(null);
		}
	};

	return (
		<Modal visible transparent animationType="slide" onRequestClose={() => dismissOffer(offer.id)}>
			<View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
				<View
					accessibilityLabel="New job request"
					style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, paddingBottom: 40, gap: space.md }}
				>
					<Row style={{ justifyContent: 'space-between' }}>
						<Badge label="New job request" tone="accent" />
						<Row gap={6}>
							<Ionicons name="timer-outline" size={16} color={urgent ? c.danger : c.textMuted} />
							<Text style={{ color: urgent ? c.danger : c.textMuted, fontWeight: '800' }}>{formatCountdown(secondsLeft)} left</Text>
						</Row>
					</Row>

					<Row gap={14}>
						<CategoryIcon category={offer.category} size={52} />
						<View style={{ flex: 1 }}>
							<Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{offer.serviceName}</Text>
							<Text style={{ color: c.textMuted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>
								{offer.id} · {offer.customerName}
							</Text>
						</View>
					</Row>

					<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
						<InfoRow icon="time-outline" label="When" value={`${formatJobDate(offer.scheduledDate)} · ${offer.timeSlot}`} />
						<InfoRow icon="location-outline" label="Area" value={`${offer.locality ?? '—'} (${offer.locationType}). Full address after you accept.`} />
						<InfoRow
							icon="wallet-outline"
							label="Payment"
							value={`${formatINR(offer.amount)} · ${offer.paymentMethod === 'pay_now' ? 'Pay now (online payment coming soon)' : 'Collect after service'} · You earn ${formatINR(offer.earning)}`}
						/>
						{offer.notes ? <InfoRow icon="document-text-outline" label="Customer note" value={offer.notes} /> : null}
					</View>

					<View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}>
						<View style={{ height: 6, width: `${Math.min(100, (secondsLeft / timeout) * 100)}%`, backgroundColor: urgent ? c.danger : c.accent }} />
					</View>

					{step === 'offer' ? (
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
							{error ? <Text style={{ color: c.danger, fontWeight: '600' }}>{error}</Text> : null}
							<Row gap={space.md}>
								<Button title="Decline" variant="outline" onPress={() => setStep('decline')} disabled={busy !== null} style={{ flex: 1 }} />
								<Button title="Accept job" variant="accent" icon="checkmark" onPress={accept} loading={busy === 'accept'} disabled={busy !== null} style={{ flex: 2 }} />
							</Row>
							<Button title="Decide later" variant="ghost" onPress={() => dismissOffer(offer.id)} />
							{offer.respondBy ? (
								<Body muted size={11}>
									If you don’t answer by {formatTime(offer.respondBy)}, the booking is cancelled and the customer can book someone else.
								</Body>
							) : null}
						</>
					) : (
						<>
							<Label>Why are you declining?</Label>
							<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
								{DECLINE_REASONS.map((r) => (
									<Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
								))}
							</View>
							{error ? <Text style={{ color: c.danger, fontWeight: '600' }}>{error}</Text> : null}
							<Row gap={space.md}>
								<Button title="Back" variant="outline" onPress={() => setStep('offer')} disabled={busy !== null} style={{ flex: 1 }} />
								<Button title="Decline job" variant="danger" onPress={decline} loading={busy === 'decline'} disabled={busy !== null} style={{ flex: 2 }} />
							</Row>
						</>
					)}
				</View>
			</View>
		</Modal>
	);
}

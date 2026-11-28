import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';

import { statusLabel, statusTone } from '@/components/JobCard';
import { Badge, Body, Button, Card, CategoryIcon, Chip, EmptyState, InfoRow, Label, OtpInput, Row, Screen, Toggle } from '@/components/ui';
import { COMMISSION_RATE } from '@/data/seed';
import { netAmount } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import { formatINR, formatPhone, formatTime } from '@/utils/format';

export default function JobDetail() {
	const c = usePalette();
	const { id } = useLocalSearchParams<{ id: string }>();
	const job = usePartnerStore((s) => s.jobs.find((j) => j.id === id));
	const allTeam = usePartnerStore((s) => s.team);
	const team = allTeam.filter((m) => m.active);
	const isAgency = usePartnerStore((s) => s.profile?.providerType === 'Agency');
	const { startJob, completeJob, cancelJob, assignJob } = usePartnerStore.getState();

	const [otp, setOtp] = useState('');
	const [otpError, setOtpError] = useState<string | null>(null);
	const [cashCollected, setCashCollected] = useState(true);

	if (!job) {
		return (
			<Screen edges={[]}>
				<EmptyState icon="alert-circle-outline" title="Job not found" message="It may have been cancelled by the customer." action="Back to jobs" onAction={() => router.back()} />
			</Screen>
		);
	}

	const call = () => Linking.openURL(`tel:+91${job.customerPhone}`);
	const navigate = () => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.address)}`);

	const handleStart = () => {
		const result = startJob(job.id, otp);
		if (result === 'started') {
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
			setOtpError(null);
		} else {
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
			setOtpError(result === 'wrong-otp' ? 'OTP does not match. Ask the customer to check the code in their booking.' : 'This job can no longer be started.');
			setOtp('');
		}
	};

	const handleComplete = () => {
		completeJob(job.id, cashCollected);
		Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
	};

	const handleCancel = () =>
		Alert.alert('Cancel this job?', 'Frequent cancellations lower your ranking in customer search.', [
			{ text: 'Keep job', style: 'cancel' },
			{ text: 'Cancel job', style: 'destructive', onPress: () => cancelJob(job.id) }
		]);

	const isPayAfter = job.paymentMethod === 'pay_after';

	return (
		<Screen edges={['bottom']}>
			<Card style={{ gap: space.md }}>
				<Row style={{ justifyContent: 'space-between' }}>
					<Label>Booking {job.id}</Label>
					<Badge label={statusLabel[job.status]} tone={statusTone[job.status]} />
				</Row>
				<Row gap={14}>
					<CategoryIcon category={job.category} size={52} />
					<View style={{ flex: 1 }}>
						<Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>{job.serviceName}</Text>
						<Body muted size={13}>
							{job.category} · {job.distanceKm} km away
						</Body>
					</View>
				</Row>
				<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
					<InfoRow icon="calendar-outline" label="When" value={`${job.date} · ${job.timeSlot}`} />
					<InfoRow icon="location-outline" label={`Address (${job.locationType})`} value={job.address} />
					{job.notes ? <InfoRow icon="document-text-outline" label="Customer note" value={job.notes} /> : null}
					<InfoRow
						icon="wallet-outline"
						label="Payment"
						value={`${formatINR(job.amount)} · ${job.paymentStatus === 'Paid' ? 'Paid online' : job.paymentStatus === 'Collected' ? 'Cash collected' : 'Collect after service'}`}
					/>
					{job.startedAt ? <InfoRow icon="play-outline" label="Started" value={formatTime(job.startedAt)} /> : null}
					{job.completedAt ? <InfoRow icon="checkmark-done-outline" label="Completed" value={formatTime(job.completedAt)} /> : null}
				</View>
			</Card>

			<Card style={{ gap: space.md }}>
				<Row gap={12}>
					<View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
						<Ionicons name="person" size={20} color={c.accentStrong} />
					</View>
					<View style={{ flex: 1 }}>
						<Body bold>{job.customerName}</Body>
						<Body muted size={12}>{formatPhone(job.customerPhone)}</Body>
					</View>
				</Row>
				{job.status === 'Accepted' || job.status === 'InProgress' ? (
					<Row gap={space.md}>
						<Button title="Call" icon="call-outline" variant="outline" onPress={call} style={{ flex: 1, minHeight: 44 }} />
						<Button title="Navigate" icon="navigate-outline" variant="outline" onPress={navigate} style={{ flex: 1, minHeight: 44 }} />
					</Row>
				) : null}
			</Card>

			{isAgency && (job.status === 'Accepted' || job.status === 'InProgress') ? (
				<Card style={{ gap: space.sm }}>
					<Label>Assign team member</Label>
					{team.length === 0 ? (
						<Body muted size={13}>Add team members from Profile → Team to assign visits.</Body>
					) : (
						<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
							{team.map((m) => (
								<Chip key={m.id} label={m.name} icon="person-outline" selected={job.assignedTo === m.id} onPress={() => assignJob(job.id, job.assignedTo === m.id ? undefined : m.id)} />
							))}
						</View>
					)}
				</Card>
			) : null}

			{job.status === 'Accepted' ? (
				<Card style={{ gap: space.md }}>
					<Body bold size={16}>Start the visit</Body>
					<Body muted size={13}>
						Ask the customer for the 4-digit Service Start OTP shown in their KozhiCare booking.
					</Body>
					<OtpInput value={otp} onChange={(v) => { setOtp(v); setOtpError(null); }} autoFocus={false} />
					{otpError ? <Text style={{ color: c.danger, fontSize: 12, fontWeight: '600' }}>{otpError}</Text> : null}
					{__DEV__ ? <Body muted size={11}>Demo hint: this customer’s OTP is {job.otp}</Body> : null}
					<Button title="Verify OTP & start job" icon="play" variant="accent" onPress={handleStart} disabled={otp.length !== 4} />
					<Button title="Cancel job" variant="danger" onPress={handleCancel} />
				</Card>
			) : null}

			{job.status === 'InProgress' ? (
				<Card style={{ gap: space.md }}>
					<Body bold size={16}>Finish the visit</Body>
					{isPayAfter ? (
						<Toggle
							value={cashCollected}
							onChange={setCashCollected}
							label={`Collected ${formatINR(job.amount)} from customer`}
							description="Cash or UPI paid directly to you. The commission is settled from your next payout."
						/>
					) : (
						<Body muted size={13}>The customer has already paid online. Nothing to collect.</Body>
					)}
					<Button title="Mark job complete" icon="checkmark-done" onPress={handleComplete} />
				</Card>
			) : null}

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
						<Body muted>KozhiCare commission ({Math.round(COMMISSION_RATE * 100)}%)</Body>
						<Body bold>−{formatINR(job.amount - netAmount(job))}</Body>
					</Row>
					<Row style={{ justifyContent: 'space-between' }}>
						<Body bold>You earn</Body>
						<Body bold size={16}>{formatINR(netAmount(job))}</Body>
					</Row>
					{job.customerRating ? <Body muted size={13}>Customer rated you {'★'.repeat(job.customerRating)}</Body> : null}
				</Card>
			) : null}
		</Screen>
	);
}

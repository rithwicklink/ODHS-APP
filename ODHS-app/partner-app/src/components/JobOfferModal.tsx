import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';

import { Badge, Button, CategoryIcon, InfoRow, Row } from '@/components/ui';
import { netAmount } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import { formatINR } from '@/utils/format';

/** Full-screen "new job" ping with a countdown, shown above every tab. */
export function JobOfferModal() {
	const c = usePalette();
	const offer = usePartnerStore((s) => s.incomingOffer);
	const acceptOffer = usePartnerStore((s) => s.acceptOffer);
	const declineOffer = usePartnerStore((s) => s.declineOffer);
	const [secondsLeft, setSecondsLeft] = useState(0);

	useEffect(() => {
		if (!offer?.expiresAt) return;
		const expires = new Date(offer.expiresAt).getTime();
		const tick = () => {
			const left = Math.max(0, Math.ceil((expires - Date.now()) / 1000));
			setSecondsLeft(left);
			if (left === 0) declineOffer();
		};
		tick();
		const id = setInterval(tick, 500);
		return () => clearInterval(id);
	}, [offer, declineOffer]);

	if (!offer) return null;

	const handleAccept = () => {
		const job = acceptOffer();
		if (job) {
			Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
			router.push(`/job/${job.id}`);
		}
	};

	return (
		<Modal visible transparent animationType="slide" onRequestClose={declineOffer}>
			<View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
				<View style={{ backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, paddingBottom: 40, gap: space.md }}>
					<Row style={{ justifyContent: 'space-between' }}>
						<Badge label="New job request" tone="accent" />
						<Row gap={6}>
							<Ionicons name="timer-outline" size={16} color={secondsLeft <= 10 ? c.danger : c.textMuted} />
							<Text style={{ color: secondsLeft <= 10 ? c.danger : c.textMuted, fontWeight: '800' }}>{secondsLeft}s</Text>
						</Row>
					</Row>

					<Row gap={14}>
						<CategoryIcon category={offer.category} size={52} />
						<View style={{ flex: 1 }}>
							<Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{offer.serviceName}</Text>
							<Text style={{ color: c.textMuted, fontSize: 13, fontWeight: '600', marginTop: 2 }}>
								{offer.customerName} · {offer.distanceKm} km away
							</Text>
						</View>
					</Row>

					<View style={{ backgroundColor: c.surfaceMuted, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 4 }}>
						<InfoRow icon="location-outline" label="Address" value={offer.address} />
						<InfoRow icon="time-outline" label="Slot" value={`${offer.date} · ${offer.timeSlot}`} />
						<InfoRow
							icon="wallet-outline"
							label="Payment"
							value={`${formatINR(offer.amount)} · ${offer.paymentMethod === 'pay_now' ? 'Paid online' : 'Collect after service'} · You earn ${formatINR(netAmount(offer))}`}
						/>
						{offer.notes ? <InfoRow icon="document-text-outline" label="Customer note" value={offer.notes} /> : null}
					</View>

					<View style={{ height: 6, borderRadius: 3, backgroundColor: c.border, overflow: 'hidden' }}>
						<View style={{ height: 6, width: `${(secondsLeft / 30) * 100}%`, backgroundColor: secondsLeft <= 10 ? c.danger : c.accent }} />
					</View>

					<Row gap={space.md}>
						<Button title="Decline" variant="outline" onPress={declineOffer} style={{ flex: 1 }} />
						<Button title="Accept job" variant="accent" icon="checkmark" onPress={handleAccept} style={{ flex: 2 }} />
					</Row>
				</View>
			</View>
		</Modal>
	);
}

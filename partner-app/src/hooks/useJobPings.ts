import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';

import { simulateIncomingJob } from '@/api/client';
import { usePartnerStore } from '@/store/usePartnerStore';

/**
 * While the partner is online and verified, listens for new bookings.
 *
 * Production: subscribe to the realtime channel (WebSocket / FCM data
 * message) here and call `receiveOffer` with the payload. The mock emits a
 * job every 12–25 seconds.
 */
export function useJobPings() {
	const isOnline = usePartnerStore((s) => s.isOnline);
	const verified = usePartnerStore((s) => s.profile?.verificationStatus === 'verified');
	const hasOffer = usePartnerStore((s) => s.incomingOffer !== null);

	useEffect(() => {
		if (!isOnline || !verified || hasOffer) return;
		const delay = 12000 + Math.random() * 13000;
		const timer = setTimeout(() => {
			const { profile, services, receiveOffer } = usePartnerStore.getState();
			if (!profile) return;
			const job = simulateIncomingJob(profile, services);
			if (job) {
				receiveOffer(job);
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
			}
		}, delay);
		return () => clearTimeout(timer);
	}, [isOnline, verified, hasOffer]);
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { loadAccount, signOut } from '@/api/session';
import { Body, Button, Card, type IconName, Screen, Subtitle, Title } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { showMessage } from '@/utils/dialog';

/**
 * Shown instead of the tabs when signed in without a verified partner business:
 * - no business on this account → registration isn't open in the app yet
 * - pending → under review;  rejected → not approved (with the reason)
 */
export function AccountStatus() {
	const c = usePalette();
	const account = usePartnerStore((s) => s.account);
	const profile = usePartnerStore((s) => s.profile);
	const [checking, setChecking] = useState(false);

	const check = async () => {
		setChecking(true);
		try {
			await loadAccount();
		} catch (e) {
			showMessage('Could not check', (e as Error).message);
		} finally {
			setChecking(false);
		}
	};

	let icon: IconName = 'construct-outline';
	let title = 'Registration coming soon';
	let text =
		'This account doesn’t have a Need partner business yet. Registering from the app is coming soon. ' +
		'Until then, the Need team can set up your business; sign in again once they have.';
	if (account === 'partner' && profile?.verificationStatus === 'pending') {
		icon = 'hourglass-outline';
		title = 'Your account is under review';
		text = `Thanks, ${profile.businessName}! Our team is checking your details. You’ll start getting job requests as soon as you’re approved.`;
	} else if (account === 'partner' && profile?.verificationStatus === 'rejected') {
		icon = 'close-circle-outline';
		title = 'Your application wasn’t approved';
		text = profile.rejectionReason
			? `Reason: ${profile.rejectionReason}. Contact Need partner support to fix this.`
			: 'Contact Need partner support to find out why and what to do next.';
	}

	return (
		<Screen edges={['top', 'bottom']}>
			<View style={{ alignItems: 'center', marginTop: space.xxl, gap: space.md }}>
				<View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
					<Ionicons name={icon} size={38} color={c.accentStrong} />
				</View>
				<Title>{title}</Title>
			</View>
			<Subtitle>{text}</Subtitle>
			<Card style={{ gap: space.sm }}>
				<Body bold>Partner support</Body>
				<Body muted size={13}>Mon–Sat, 8 AM – 8 PM · partners@need.example</Body>
			</Card>
			<Button title="Check again" icon="refresh" onPress={check} loading={checking} />
			<Button title="Log out" variant="ghost" onPress={() => signOut()} />
		</Screen>
	);
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Text, View } from 'react-native';

import { Badge, Body, Card, type IconName, Row, Screen } from '@/components/ui';
import { registrationProgress } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { formatDate, formatPhone } from '@/utils/format';

export default function Profile() {
	const c = usePalette();
	const profile = usePartnerStore((s) => s.profile)!;
	const teamSize = usePartnerStore((s) => s.team.length);
	const signOut = usePartnerStore((s) => s.signOut);
	const isAgency = profile.providerType === 'Agency';
	const docsPct = Math.round(registrationProgress(profile) * 100);

	const confirmSignOut = () =>
		Alert.alert('Log out?', 'You will stop receiving job requests on this device.', [
			{ text: 'Cancel', style: 'cancel' },
			{ text: 'Log out', style: 'destructive', onPress: signOut }
		]);

	return (
		<Screen>
			<Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl }}>
				<View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.inverseBg, alignItems: 'center', justifyContent: 'center' }}>
					<Text style={{ color: c.inverseText, fontSize: 30, fontWeight: '900' }}>{profile.businessName[0]}</Text>
				</View>
				<Text style={{ color: c.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>{profile.businessName}</Text>
				<Body muted size={13}>
					{profile.ownerName} · {formatPhone(profile.phone)}
				</Body>
				<Row gap={6}>
					<Badge label={profile.providerType} tone="info" />
					<Badge
						label={profile.verificationStatus === 'verified' ? 'Verified' : profile.verificationStatus === 'pending' ? 'Under review' : 'Rejected'}
						tone={profile.verificationStatus === 'verified' ? 'success' : profile.verificationStatus === 'pending' ? 'accent' : 'danger'}
					/>
				</Row>
				<Body muted size={12}>
					Partner ID {profile.id} · since {formatDate(profile.joinedAt)}
				</Body>
			</Card>

			<Card style={{ paddingVertical: space.xs }}>
				<MenuItem icon="storefront-outline" label="Business details" detail={profile.categories.join(', ')} onPress={() => router.push('/profile-edit')} />
				<MenuItem icon="map-outline" label="Service areas" detail={`${profile.serviceAreas.length} areas · base ${profile.baseLocation}`} onPress={() => router.push('/profile-edit')} />
				<MenuItem icon="shield-checkmark-outline" label="Verification documents" detail={`${docsPct}% of required uploaded`} onPress={() => router.push('/documents')} />
				{isAgency ? <MenuItem icon="people-outline" label="Team members" detail={`${teamSize} members`} onPress={() => router.push('/team')} /> : null}
				<MenuItem icon="wallet-outline" label="Earnings & payouts" onPress={() => router.push('/earnings')} last />
			</Card>

			<Card style={{ paddingVertical: space.xs }}>
				<MenuItem icon="help-buoy-outline" label="Partner support" detail="Call or WhatsApp the partner desk" onPress={() => Alert.alert('Partner support', 'Mon–Sat, 8 AM – 8 PM\npartners@kozhicare.example')} />
				<MenuItem icon="log-out-outline" label="Log out" danger onPress={confirmSignOut} last />
			</Card>

			<Text style={{ color: c.textMuted, fontSize: 11, textAlign: 'center' }}>KozhiCare Partner v1.0.0</Text>
		</Screen>
	);
}

function MenuItem({ icon, label, detail, onPress, danger, last }: { icon: IconName; label: string; detail?: string; onPress: () => void; danger?: boolean; last?: boolean }) {
	const c = usePalette();
	return (
		<Card onPress={onPress} style={{ borderWidth: 0, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.border, backgroundColor: 'transparent' }}>
			<Row gap={14}>
				<Ionicons name={icon} size={20} color={danger ? c.danger : c.textMuted} />
				<View style={{ flex: 1 }}>
					<Text style={{ color: danger ? c.danger : c.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
					{detail ? (
						<Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12, marginTop: 2 }}>
							{detail}
						</Text>
					) : null}
				</View>
				{!danger ? <Ionicons name="chevron-forward" size={18} color={c.textMuted} /> : null}
			</Row>
		</Card>
	);
}

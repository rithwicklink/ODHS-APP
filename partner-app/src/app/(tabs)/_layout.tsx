import Ionicons from '@expo/vector-icons/Ionicons';
import { Slot, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { JobOfferModal } from '@/components/JobOfferModal';
import type { IconName } from '@/components/ui';
import { useJobPings } from '@/hooks/useJobPings';
import { usePartnerStore } from '@/store/usePartnerStore';
import { usePalette } from '@/theme';

const icon = (name: IconName) =>
	function TabIcon({ color, size }: { color: ColorValue; size: number }) {
		return <Ionicons name={name} size={size} color={color as string} />;
	};

export default function TabsLayout() {
	// Not verified (no business yet, or under review): no tabs; Home shows AccountStatus instead.
	// (A layout must always render a navigator or <Slot />, or Expo Router loops.)
	const verified = usePartnerStore((s) => s.account === 'partner' && s.profile?.verificationStatus === 'verified');
	return verified ? <Workspace /> : <Slot />;
}

function Workspace() {
	const c = usePalette();
	// badge: new requests waiting for an answer, else upcoming visits
	const newCount = usePartnerStore((s) => s.jobs.filter((j) => j.status === 'Offered').length);
	const upcoming = usePartnerStore((s) => s.jobs.filter((j) => j.status === 'Accepted' || j.status === 'InProgress').length);
	useJobPings();

	return (
		<>
			<Tabs
				screenOptions={{
					headerShown: false,
					tabBarActiveTintColor: c.accentStrong,
					tabBarInactiveTintColor: c.textMuted,
					tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
					tabBarLabelStyle: { fontWeight: '700', fontSize: 11 }
				}}
			>
				<Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline') }} />
				<Tabs.Screen name="jobs" options={{ title: 'Jobs', tabBarIcon: icon('briefcase-outline'), tabBarBadge: newCount || upcoming || undefined }} />
				<Tabs.Screen name="services" options={{ title: 'Services', tabBarIcon: icon('construct-outline') }} />
				<Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: icon('wallet-outline') }} />
				<Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
			</Tabs>
			<JobOfferModal />
		</>
	);
}

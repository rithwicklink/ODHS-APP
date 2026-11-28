import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import { JobOfferModal } from '@/components/JobOfferModal';
import type { IconName } from '@/components/ui';
import { useJobPings } from '@/hooks/useJobPings';
import { upcomingJobs } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { usePalette } from '@/theme';

const icon = (name: IconName) =>
	function TabIcon({ color, size }: { color: ColorValue; size: number }) {
		return <Ionicons name={name} size={size} color={color as string} />;
	};

export default function TabsLayout() {
	const c = usePalette();
	const upcoming = usePartnerStore((s) => upcomingJobs(s.jobs).length);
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
				<Tabs.Screen name="jobs" options={{ title: 'Jobs', tabBarIcon: icon('briefcase-outline'), tabBarBadge: upcoming || undefined }} />
				<Tabs.Screen name="services" options={{ title: 'Services', tabBarIcon: icon('construct-outline') }} />
				<Tabs.Screen name="earnings" options={{ title: 'Earnings', tabBarIcon: icon('wallet-outline') }} />
				<Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon('person-circle-outline') }} />
			</Tabs>
			<JobOfferModal />
		</>
	);
}

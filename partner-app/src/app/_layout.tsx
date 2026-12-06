import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useHydrated, usePartnerStore } from '@/store/usePartnerStore';
import { usePalette } from '@/theme';

export default function RootLayout() {
	const hydrated = useHydrated();
	const isRegistered = usePartnerStore((s) => s.token !== null && s.profile !== null);
	const c = usePalette();

	if (!hydrated) return <View style={{ flex: 1, backgroundColor: c.background }} />;

	return (
		<SafeAreaProvider>
			<StatusBar style="auto" />
			<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
				{/* Signed out, or signed in but registration not finished */}
				<Stack.Protected guard={!isRegistered}>
					<Stack.Screen name="(auth)" />
				</Stack.Protected>

				{/* Registered partners */}
				<Stack.Protected guard={isRegistered}>
					<Stack.Screen name="(tabs)" />
					<Stack.Screen name="job/[id]" options={headerOptions('Job details', c)} />
					<Stack.Screen name="service/edit" options={{ ...headerOptions('Service', c), presentation: 'modal' }} />
					<Stack.Screen name="team" options={headerOptions('Team', c)} />
					<Stack.Screen name="profile-edit" options={headerOptions('Business details', c)} />
					<Stack.Screen name="documents" options={headerOptions('Verification documents', c)} />
				</Stack.Protected>
			</Stack>
		</SafeAreaProvider>
	);
}

function headerOptions(title: string, c: ReturnType<typeof usePalette>) {
	return {
		headerShown: true,
		title,
		headerShadowVisible: false,
		headerStyle: { backgroundColor: c.background },
		headerTintColor: c.text,
		headerTitleStyle: { fontWeight: '800' as const }
	};
}

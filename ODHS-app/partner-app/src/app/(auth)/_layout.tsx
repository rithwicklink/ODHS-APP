import { Stack } from 'expo-router';

import { usePartnerStore } from '@/store/usePartnerStore';
import { usePalette } from '@/theme';

export default function AuthLayout() {
	const signedIn = usePartnerStore((s) => s.token !== null);
	const c = usePalette();
	return (
		<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
			<Stack.Screen name="index" />
			<Stack.Screen name="login" />
			<Stack.Protected guard={signedIn}>
				<Stack.Screen name="register" />
			</Stack.Protected>
		</Stack>
	);
}

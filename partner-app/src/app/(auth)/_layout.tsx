import { Stack } from 'expo-router';

import { usePalette } from '@/theme';

export default function AuthLayout() {
	const c = usePalette();
	return (
		<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
			<Stack.Screen name="index" />
			<Stack.Screen name="login" />
		</Stack>
	);
}

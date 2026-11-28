import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Row } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space } from '@/theme';

const perks = [
	{ icon: 'flash-outline', title: 'Live job pings', text: 'Get booking requests from customers near you in real time.' },
	{ icon: 'construct-outline', title: 'List your services', text: 'Set your own prices, inclusions and service areas.' },
	{ icon: 'wallet-outline', title: 'Track earnings', text: 'Daily earnings, cash collected and weekly payouts.' }
] as const;

export default function Welcome() {
	// Signed in but registration unfinished → resume the wizard.
	const resumeRegistration = usePartnerStore((s) => s.token !== null && s.profile === null);
	if (resumeRegistration) return <Redirect href="/register" />;

	return (
		<ImageBackground source={require('../../../assets/hero.jpg')} style={{ flex: 1, backgroundColor: '#0a0a0b' }} blurRadius={12}>
			<View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.65)' }]} />
			<SafeAreaView style={{ flex: 1, padding: space.xl, justifyContent: 'space-between' }}>
				<Row gap={10}>
					<View style={styles.logo}>
						<Text style={{ color: '#fff', fontWeight: '900', fontSize: 18 }}>K</Text>
					</View>
					<Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>
						KozhiCare<Text style={{ color: '#F59E0B' }}>.</Text> <Text style={{ color: '#d4d4d4', fontWeight: '600' }}>Partner</Text>
					</Text>
				</Row>

				<View style={{ gap: space.lg }}>
					<View style={styles.pill}>
						<Ionicons name="location" size={13} color="#FBBF24" />
						<Text style={{ color: '#e5e5e5', fontSize: 12, fontWeight: '700' }}>For agencies & pros in Kozhikode</Text>
					</View>
					<Text style={styles.hero}>
						Grow your service business with <Text style={{ color: '#F59E0B' }}>KozhiCare.</Text>
					</Text>
					<Text style={{ color: '#d4d4d4', fontSize: 15, lineHeight: 22 }}>
						Cleaning agencies, electricians, plumbers and AC technicians: register once, get verified, and start receiving bookings.
					</Text>
					<View style={{ gap: space.md }}>
						{perks.map((p) => (
							<Row key={p.title} gap={12} style={styles.perk}>
								<Ionicons name={p.icon} size={20} color="#FBBF24" />
								<View style={{ flex: 1 }}>
									<Text style={{ color: '#fff', fontWeight: '800' }}>{p.title}</Text>
									<Text style={{ color: '#bdbdbd', fontSize: 12, marginTop: 2 }}>{p.text}</Text>
								</View>
							</Row>
						))}
					</View>
				</View>

				<View style={{ gap: space.sm }}>
					<Button title="Register or sign in" variant="accent" icon="arrow-forward" onPress={() => router.push('/login')} />
					<Text style={{ color: '#a3a3a3', fontSize: 11, textAlign: 'center' }}>© 2026 KozhiCare Platform · Built for Kozhikode, Kerala</Text>
				</View>
			</SafeAreaView>
		</ImageBackground>
	);
}

const styles = StyleSheet.create({
	logo: { width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
	pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
	hero: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -0.8, lineHeight: 40 },
	perk: { padding: 14, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }
});

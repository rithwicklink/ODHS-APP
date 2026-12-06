import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { partnerApi } from '@/api/client';
import { JobCard } from '@/components/JobCard';
import { Body, Button, Card, EmptyState, type IconName, Row, Screen, SectionHeader, StatTile } from '@/components/ui';
import { summarizeEarnings, upcomingJobs } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import { formatINR } from '@/utils/format';

export default function Home() {
	const c = usePalette();
	const profile = usePartnerStore((s) => s.profile)!;
	const jobs = usePartnerStore((s) => s.jobs);
	const payouts = usePartnerStore((s) => s.payouts);
	const services = usePartnerStore((s) => s.services);
	const team = usePartnerStore((s) => s.team);
	const isOnline = usePartnerStore((s) => s.isOnline);
	const setOnline = usePartnerStore((s) => s.setOnline);
	const updateProfile = usePartnerStore((s) => s.updateProfile);
	const [checking, setChecking] = useState(false);

	const earnings = summarizeEarnings(jobs, payouts);
	const upcoming = upcomingJobs(jobs);
	const activeServices = services.filter((s) => s.active).length;
	const verified = profile.verificationStatus === 'verified';
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

	const checkStatus = async () => {
		setChecking(true);
		try {
			updateProfile({ verificationStatus: await partnerApi.fetchVerificationStatus(profile) });
		} finally {
			setChecking(false);
		}
	};

	return (
		<Screen>
			<Row style={{ justifyContent: 'space-between' }}>
				<View style={{ flex: 1 }}>
					<Body muted size={13}>{greeting},</Body>
					<Text numberOfLines={1} style={{ color: c.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5 }}>
						{profile.businessName}
					</Text>
				</View>
				<Pressable onPress={() => router.push('/profile')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.inverseBg, alignItems: 'center', justifyContent: 'center' }}>
					<Text style={{ color: c.inverseText, fontWeight: '900', fontSize: 16 }}>{profile.businessName[0]}</Text>
				</Pressable>
			</Row>

			{!verified ? (
				<Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent', gap: space.sm }}>
					<Row gap={10}>
						<Ionicons name="hourglass-outline" size={20} color={c.accentStrong} />
						<Body bold>Verification in progress</Body>
					</Row>
					<Body muted size={13}>
						Our team is reviewing your documents. You’ll start receiving job requests once approved. Meanwhile, set up your services and prices.
					</Body>
					<Row gap={space.sm}>
						<Button title="Check status" variant="primary" onPress={checkStatus} loading={checking} style={{ flex: 1, minHeight: 42 }} />
						<Button title="Documents" variant="outline" onPress={() => router.push('/documents')} style={{ flex: 1, minHeight: 42 }} />
					</Row>
				</Card>
			) : (
				<Pressable
					onPress={() => setOnline(!isOnline)}
					accessibilityRole="switch"
					accessibilityState={{ checked: isOnline }}
					style={{ borderRadius: radius.xl, padding: space.xl, backgroundColor: isOnline ? c.success : c.inverseBg, gap: 6 }}
				>
					<Row style={{ justifyContent: 'space-between' }}>
						<Text style={{ color: isOnline ? '#fff' : c.inverseText, fontSize: 22, fontWeight: '900' }}>{isOnline ? "You're online" : "You're offline"}</Text>
						<View style={{ width: 58, height: 32, borderRadius: 16, padding: 4, backgroundColor: isOnline ? 'rgba(255,255,255,0.3)' : 'rgba(128,128,128,0.4)' }}>
							<View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', transform: [{ translateX: isOnline ? 26 : 0 }] }} />
						</View>
					</Row>
					<Text style={{ color: isOnline ? 'rgba(255,255,255,0.9)' : c.inverseText, opacity: isOnline ? 1 : 0.7, fontSize: 13, fontWeight: '600' }}>
						{isOnline
							? activeServices > 0
								? `Listening for bookings across ${profile.serviceAreas.length} areas…`
								: 'No active services: customers cannot book you yet.'
							: 'Go online to receive live job requests from nearby customers.'}
					</Text>
				</Pressable>
			)}

			<Row gap={space.md}>
				<StatTile icon="cash-outline" label="Today's earnings" value={formatINR(earnings.today)} />
				<StatTile icon="checkmark-done-outline" label="Jobs done today" value={String(earnings.completedToday)} tone={c.success} />
			</Row>
			<Row gap={space.md}>
				<StatTile icon="star-outline" label="Rating" value={earnings.avgRating ? `${earnings.avgRating} ★` : profile.rating ? `${profile.rating} ★` : 'New'} tone={c.accent} />
				<StatTile icon="layers-outline" label="Live services" value={`${activeServices}/${services.length}`} tone={c.info} />
			</Row>

			<SectionHeader title="Upcoming jobs" action={upcoming.length ? 'See all' : undefined} onAction={() => router.push('/jobs')} />
			{upcoming.length === 0 ? (
				<EmptyState
					icon="briefcase-outline"
					title="No upcoming jobs"
					message={verified ? 'Go online and accepted bookings will show up here.' : 'Jobs appear here once your account is verified.'}
				/>
			) : (
				upcoming.slice(0, 3).map((job) => (
					<JobCard key={job.id} job={job} assigneeName={team.find((m) => m.id === job.assignedTo)?.name} onPress={() => router.push(`/job/${job.id}`)} />
				))
			)}

			<SectionHeader title="Quick actions" />
			<Row gap={space.md}>
				<QuickAction icon="add-circle-outline" label="Add service" onPress={() => router.push('/service/edit')} />
				{profile.providerType === 'Agency' ? (
					<QuickAction icon="people-outline" label="Team" onPress={() => router.push('/team')} />
				) : (
					<QuickAction icon="map-outline" label="Areas" onPress={() => router.push('/profile-edit')} />
				)}
				<QuickAction icon="wallet-outline" label="Payouts" onPress={() => router.push('/earnings')} />
			</Row>
		</Screen>
	);
}

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
	const c = usePalette();
	return (
		<Card onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: space.lg }}>
			<Ionicons name={icon} size={22} color={c.accentStrong} />
			<Text style={{ color: c.text, fontWeight: '700', fontSize: 12 }}>{label}</Text>
		</Card>
	);
}

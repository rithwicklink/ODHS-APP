import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AccountStatus } from '@/components/AccountStatus';
import { JobCard } from '@/components/JobCard';
import { Body, Card, EmptyState, type IconName, Row, Screen, SectionHeader, StatTile } from '@/components/ui';
import { POLL_SECONDS } from '@/hooks/useJobPings';
import { summarizeEarnings, upcomingJobs } from '@/store/selectors';
import { openOffers, usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import { formatINR } from '@/utils/format';

export default function Home() {
	const verified = usePartnerStore((s) => s.account === 'partner' && s.profile?.verificationStatus === 'verified');
	return verified ? <Dashboard /> : <AccountStatus />;
}

function Dashboard() {
	const c = usePalette();
	const profile = usePartnerStore((s) => s.profile)!;
	const jobs = usePartnerStore((s) => s.jobs);
	const payouts = usePartnerStore((s) => s.payouts);
	const services = usePartnerStore((s) => s.services);
	const dismissed = usePartnerStore((s) => s.dismissedOffers);

	const earnings = summarizeEarnings(jobs, payouts);
	const upcoming = upcomingJobs(jobs);
	const activeServices = services.filter((s) => s.active).length;
	const offers = openOffers(jobs);
	const waiting = offers.filter((j) => dismissed.includes(j.id));
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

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

			<View style={{ borderRadius: radius.xl, padding: space.xl, backgroundColor: c.success, gap: 6 }}>
				<Row gap={10}>
					<View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' }} />
					<Text style={{ color: '#fff', fontSize: 20, fontWeight: '900' }}>Receiving bookings</Text>
				</Row>
				<Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' }}>
					{activeServices > 0
						? `New requests in your ${profile.serviceAreas.length} areas pop up here while the app is open (checked every ${POLL_SECONDS} s). Keep it open to answer within 15 minutes.`
						: 'No active services: customers cannot book you yet.'}
				</Text>
			</View>

			{waiting.length > 0 ? (
				<Pressable onPress={() => router.push('/jobs')}>
					<Card style={{ backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
						<Row gap={10}>
							<Ionicons name="notifications" size={20} color={c.accentStrong} />
							<Body bold>
								{waiting.length} request{waiting.length > 1 ? 's' : ''} waiting for your answer
							</Body>
						</Row>
					</Card>
				</Pressable>
			) : null}

			<Row gap={space.md}>
				<StatTile icon="cash-outline" label="Today's earnings" value={formatINR(earnings.today)} />
				<StatTile icon="checkmark-done-outline" label="Jobs done today" value={String(earnings.completedToday)} tone={c.success} />
			</Row>
			<Row gap={space.md}>
				<StatTile icon="star-outline" label="Rating" value={profile.ratingCount ? `${profile.rating.toFixed(1)} ★` : 'New'} tone={c.accent} />
				<StatTile icon="layers-outline" label="Live services" value={`${activeServices}/${services.length}`} tone={c.info} />
			</Row>

			<SectionHeader title="Upcoming jobs" action={upcoming.length ? 'See all' : undefined} onAction={() => router.push('/jobs')} />
			{upcoming.length === 0 ? (
				<EmptyState icon="briefcase-outline" title="No upcoming jobs" message="Bookings you accept show up here." />
			) : (
				upcoming.slice(0, 3).map((job) => (
					<JobCard key={job.id} job={job} onPress={() => router.push(`/job/${job.id}`)} />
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

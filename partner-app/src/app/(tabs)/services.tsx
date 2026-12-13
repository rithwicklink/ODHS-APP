import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Badge, Body, Button, Card, CategoryIcon, EmptyState, PreviewNotice, Row, Screen, Subtitle, Title } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { formatINR } from '@/utils/format';

export default function Services() {
	const c = usePalette();
	const services = usePartnerStore((s) => s.services);
	const toggleServiceActive = usePartnerStore((s) => s.toggleServiceActive);

	return (
		<Screen>
			<Row style={{ justifyContent: 'space-between' }}>
				<Title>My services</Title>
				<Button title="Add" icon="add" variant="accent" onPress={() => router.push('/service/edit')} style={{ minHeight: 40, paddingHorizontal: 16 }} />
			</Row>
			<Subtitle>Active services are listed in the Need customer app under your business name.</Subtitle>
			<PreviewNotice text="These are your services from your Need account. Adding, editing or pausing them here is saved on this phone only for now." />

			{services.length === 0 ? (
				<EmptyState icon="construct-outline" title="No services yet" message="Add the services you offer with your price, duration and what's included." action="Add a service" onAction={() => router.push('/service/edit')} />
			) : (
				services.map((s) => (
					<Card key={s.id} onPress={() => router.push({ pathname: '/service/edit', params: { id: s.id } })} style={{ gap: space.md, opacity: s.active ? 1 : 0.65 }}>
						<Row gap={12} style={{ alignItems: 'flex-start' }}>
							<CategoryIcon category={s.category} />
							<View style={{ flex: 1, gap: 2 }}>
								<Body bold>{s.name}</Body>
								<Body muted size={12}>
									{s.category} · {s.duration}
								</Body>
							</View>
							<Text style={{ color: c.text, fontWeight: '800', fontSize: 16 }}>{formatINR(s.price)}</Text>
						</Row>
						<Row style={{ justifyContent: 'space-between' }}>
							<Row gap={6}>
								{s.tag ? <Badge label={s.tag} tone="accent" /> : null}
								{s.availableToday ? <Badge label="Same day" tone="info" /> : null}
								{s.reviews > 0 ? (
									<Row gap={3}>
										<Ionicons name="star" size={12} color={c.accent} />
										<Body muted size={12}>
											{s.rating} ({s.reviews})
										</Body>
									</Row>
								) : null}
							</Row>
							<Pressable
								onPress={() => toggleServiceActive(s.id)}
								hitSlop={10}
								accessibilityRole="switch"
								accessibilityState={{ checked: s.active }}
								style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
							>
								<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: s.active ? c.success : c.textMuted }} />
								<Text style={{ color: s.active ? c.success : c.textMuted, fontWeight: '800', fontSize: 12 }}>{s.active ? 'Live' : 'Paused'}</Text>
							</Pressable>
						</Row>
					</Card>
				))
			)}
		</Screen>
	);
}

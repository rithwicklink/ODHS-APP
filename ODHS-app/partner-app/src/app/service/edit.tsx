import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { Body, Button, Card, Chip, Field, Label, Row, Screen, Toggle } from '@/components/ui';
import { SERVICE_TEMPLATES } from '@/data/seed';
import { toCustomerListing } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { type PartnerService, SERVICE_CATEGORIES, type ServiceCategory } from '@/types/domain';
import { formatINR, newServiceId } from '@/utils/format';

const DURATIONS = ['30 mins', '45 mins', '60 mins', '90 mins', '2 hrs', '4 hrs'];

export default function EditService() {
	const c = usePalette();
	const { id } = useLocalSearchParams<{ id?: string }>();
	const existing = usePartnerStore((s) => s.services.find((x) => x.id === id));
	const profile = usePartnerStore((s) => s.profile)!;
	const { upsertService, removeService } = usePartnerStore.getState();

	const [category, setCategory] = useState<ServiceCategory>(existing?.category ?? profile.categories[0] ?? 'Cleaning');
	const [name, setName] = useState(existing?.name ?? '');
	const [price, setPrice] = useState(existing ? String(existing.price) : '');
	const [duration, setDuration] = useState(existing?.duration ?? '60 mins');
	const [tag, setTag] = useState(existing?.tag ?? '');
	const [description, setDescription] = useState(existing?.description ?? '');
	const [inclusions, setInclusions] = useState((existing?.inclusions ?? []).join('\n'));
	const [active, setActive] = useState(existing?.active ?? true);
	const [availableToday, setAvailableToday] = useState(existing?.availableToday ?? true);

	const priceNum = Number(price);
	const valid = name.trim().length >= 4 && priceNum >= 50 && description.trim().length >= 10;

	const applyTemplate = (t: (typeof SERVICE_TEMPLATES)[ServiceCategory][number]) => {
		setName(t.name);
		setPrice(String(t.price));
		setDuration(t.duration);
		setTag(t.tag);
		setDescription(t.description);
		setInclusions(t.inclusions.join('\n'));
	};

	const draft: PartnerService = {
		id: existing?.id ?? '',
		name: name.trim(),
		category,
		price: priceNum || 0,
		duration,
		tag: tag.trim(),
		description: description.trim(),
		inclusions: inclusions
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean),
		active,
		availableToday,
		rating: existing?.rating ?? 0,
		reviews: existing?.reviews ?? 0
	};

	const save = () => {
		upsertService({ ...draft, id: draft.id || newServiceId(name) });
		router.back();
	};

	const remove = () =>
		Alert.alert('Delete service?', 'Customers will no longer be able to book it.', [
			{ text: 'Cancel', style: 'cancel' },
			{
				text: 'Delete',
				style: 'destructive',
				onPress: () => {
					removeService(existing!.id);
					router.back();
				}
			}
		]);

	const preview = toCustomerListing(draft, profile);

	return (
		<Screen edges={['bottom']} footer={<Button title={existing ? 'Save changes' : 'Publish service'} variant="accent" icon="checkmark" onPress={save} disabled={!valid} />}>
			<Label>Category</Label>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
				{SERVICE_CATEGORIES.map((cat) => (
					<Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} />
				))}
			</View>

			{!existing ? (
				<>
					<Label>Start from a template</Label>
					<View style={{ gap: space.sm }}>
						{SERVICE_TEMPLATES[category].map((t) => (
							<Pressable key={t.name} onPress={() => applyTemplate(t)} style={{ padding: space.md, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border }}>
								<Body bold size={13}>{t.name}</Body>
								<Body muted size={12}>
									{formatINR(t.price)} · {t.duration}
								</Body>
							</Pressable>
						))}
					</View>
				</>
			) : null}

			<Field label="Service name" value={name} onChangeText={setName} placeholder="e.g. Kitchen Deep Cleaning" />
			<Field label="Price (₹)" prefix="₹" value={price} onChangeText={(t) => setPrice(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="499" error={price && priceNum < 50 ? 'Minimum price is ₹50' : undefined} />
			<Label>Duration</Label>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.sm }}>
				{DURATIONS.map((d) => (
					<Chip key={d} label={d} selected={duration === d} onPress={() => setDuration(d)} />
				))}
			</View>
			<Field label="Highlight tag (optional)" value={tag} onChangeText={setTag} placeholder="e.g. 30m Arrival, Eco Products" maxLength={20} />
			<Field label="Description" value={description} onChangeText={setDescription} multiline placeholder="What does the customer get?" />
			<Field label="What's included (one per line)" value={inclusions} onChangeText={setInclusions} multiline placeholder={'Inspection & diagnosis\n30-day service warranty'} />

			<Card style={{ paddingVertical: space.xs }}>
				<Toggle value={active} onChange={setActive} label="Live on KozhiCare" description="Customers can find and book this service" />
				<Toggle value={availableToday} onChange={setAvailableToday} label="Same-day bookings" description="Show as available today and accept express slots" />
			</Card>

			<Label>Customer preview</Label>
			<Card style={{ gap: 6 }}>
				<Row style={{ justifyContent: 'space-between' }}>
					<Text style={{ color: c.accentStrong, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>{preview.tag || preview.category}</Text>
					<Body muted size={11}>
						{preview.providerType} · {preview.location}
					</Body>
				</Row>
				<Body bold size={16}>{preview.name || 'Service name'}</Body>
				<Body muted size={12}>by {preview.providerName}</Body>
				<Body size={13}>{preview.description || 'Description'}</Body>
				<Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
					<Body bold size={18}>{formatINR(preview.price)}</Body>
					<Body muted size={12}>{preview.duration}</Body>
				</Row>
			</Card>

			{existing ? <Button title="Delete service" variant="danger" icon="trash-outline" onPress={remove} /> : null}
		</Screen>
	);
}

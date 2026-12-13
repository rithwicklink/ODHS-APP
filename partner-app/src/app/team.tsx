import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Badge, Body, Button, Card, Chip, EmptyState, Field, Label, Row, Screen, Subtitle, PreviewNotice } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/types/domain';
import { formatPhone, isValidPhone, randomId } from '@/utils/format';

export default function Team() {
	const c = usePalette();
	const team = usePartnerStore((s) => s.team);
	const jobs = usePartnerStore((s) => s.jobs);
	const categories = usePartnerStore((s) => s.profile!.categories);
	const { addTeamMember, toggleTeamMember } = usePartnerStore.getState();

	const [adding, setAdding] = useState(false);
	const [name, setName] = useState('');
	const [phone, setPhone] = useState('');
	const [skill, setSkill] = useState<ServiceCategory>(categories[0] ?? 'Cleaning');

	const save = () => {
		addTeamMember({ id: randomId('tm'), name: name.trim(), phone, skill, active: true });
		setName('');
		setPhone('');
		setAdding(false);
	};

	const openJobs = (name: string) => jobs.filter((j) => j.assignedTo === name && (j.status === 'Accepted' || j.status === 'InProgress')).length;

	return (
		<Screen edges={['bottom']}>
			<Subtitle>Pick a team member when you accept a booking. Inactive members can’t be picked.</Subtitle>
			<PreviewNotice text="Your team list comes from your Need account. Adding or pausing members here is saved on this phone only for now." />

			{team.length === 0 && !adding ? <EmptyState icon="people-outline" title="No team members" message="Add the staff who go out on visits." /> : null}

			{team.map((m) => (
				<Card key={m.id} style={{ opacity: m.active ? 1 : 0.6 }}>
					<Row gap={12}>
						<View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
							<Body bold>{m.name[0]}</Body>
						</View>
						<View style={{ flex: 1 }}>
							<Body bold>{m.name}</Body>
							<Body muted size={12}>
								{m.skill} · {openJobs(m.name)} open jobs
							</Body>
						</View>
						<Pressable onPress={() => Linking.openURL(`tel:+91${m.phone}`)} hitSlop={8} accessibilityLabel={`Call ${m.name}`}>
							<Ionicons name="call-outline" size={20} color={c.textMuted} />
						</Pressable>
						<Pressable onPress={() => toggleTeamMember(m.id)} hitSlop={8}>
							<Badge label={m.active ? 'Active' : 'Inactive'} tone={m.active ? 'success' : 'neutral'} />
						</Pressable>
					</Row>
				</Card>
			))}

			{adding ? (
				<Card style={{ gap: 0 }}>
					<Field label="Name" icon="person-outline" value={name} onChangeText={setName} placeholder="Full name" autoFocus />
					<Field
						label="Mobile"
						icon="call-outline"
						prefix="+91"
						value={phone}
						onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
						keyboardType="phone-pad"
						placeholder="98470 12345"
						error={phone.length === 10 && !isValidPhone(phone) ? 'Invalid number' : undefined}
					/>
					<Label>Primary skill</Label>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm }}>
						{SERVICE_CATEGORIES.map((cat) => (
							<Chip key={cat} label={cat} selected={skill === cat} onPress={() => setSkill(cat)} />
						))}
					</View>
					{phone && isValidPhone(phone) ? <Body muted size={12}>They’ll get an SMS invite at {formatPhone(phone)}.</Body> : null}
					<Row gap={space.md} style={{ marginTop: space.md }}>
						<Button title="Cancel" variant="outline" onPress={() => setAdding(false)} style={{ flex: 1 }} />
						<Button title="Add member" onPress={save} disabled={name.trim().length < 2 || !isValidPhone(phone)} style={{ flex: 2 }} />
					</Row>
				</Card>
			) : (
				<Button title="Add team member" icon="person-add-outline" variant="accent" onPress={() => setAdding(true)} />
			)}
		</Screen>
	);
}

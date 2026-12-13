import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, Field, Label, PreviewNotice, Screen } from '@/components/ui';
import { KOZHIKODE_AREAS } from '@/data/seed';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space } from '@/theme';
import { SERVICE_CATEGORIES, type ServiceCategory } from '@/types/domain';
import { isValidEmail } from '@/utils/format';

export default function ProfileEdit() {
	const profile = usePartnerStore((s) => s.profile)!;
	const updateProfile = usePartnerStore((s) => s.updateProfile);
	const isAgency = profile.providerType === 'Agency';

	const [businessName, setBusinessName] = useState(profile.businessName);
	const [ownerName, setOwnerName] = useState(profile.ownerName);
	const [email, setEmail] = useState(profile.email);
	const [staffCount, setStaffCount] = useState(String(profile.staffCount ?? ''));
	const [experienceYears, setExperienceYears] = useState(String(profile.experienceYears ?? ''));
	const [categories, setCategories] = useState<ServiceCategory[]>(profile.categories);
	const [baseLocation, setBaseLocation] = useState(profile.baseLocation);
	const [serviceAreas, setServiceAreas] = useState<string[]>(profile.serviceAreas);

	const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
	const valid = businessName.trim().length >= 3 && ownerName.trim().length >= 2 && (!email || isValidEmail(email)) && categories.length > 0 && serviceAreas.length > 0;

	const save = () => {
		updateProfile({
			businessName: businessName.trim(),
			ownerName: ownerName.trim(),
			email: email.trim(),
			staffCount: isAgency ? Number(staffCount) || undefined : undefined,
			experienceYears: !isAgency ? Number(experienceYears) || undefined : undefined,
			categories,
			baseLocation,
			serviceAreas: serviceAreas.includes(baseLocation) ? serviceAreas : [baseLocation, ...serviceAreas]
		});
		router.back();
	};

	return (
		<Screen edges={['bottom']} footer={<Button title="Save" variant="accent" icon="checkmark" onPress={save} disabled={!valid} />}>
			<PreviewNotice />
			<Field label={isAgency ? 'Agency name' : 'Display name'} icon="storefront-outline" value={businessName} onChangeText={setBusinessName} />
			<Field label="Owner name" icon="person-outline" value={ownerName} onChangeText={setOwnerName} />
			<Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" error={email && !isValidEmail(email) ? 'Enter a valid email' : undefined} />
			{isAgency ? (
				<Field label="Number of staff" icon="people-outline" value={staffCount} onChangeText={(t) => setStaffCount(t.replace(/\D/g, ''))} keyboardType="number-pad" />
			) : (
				<Field label="Years of experience" icon="ribbon-outline" value={experienceYears} onChangeText={(t) => setExperienceYears(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" />
			)}
			<Label>Categories</Label>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
				{SERVICE_CATEGORIES.map((cat) => (
					<Chip key={cat} label={cat} selected={categories.includes(cat)} onPress={() => setCategories((l) => toggle(l, cat))} />
				))}
			</View>
			<Label>Base location</Label>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
				{KOZHIKODE_AREAS.map((a) => (
					<Chip key={a} label={a} icon="home-outline" selected={baseLocation === a} onPress={() => setBaseLocation(a)} />
				))}
			</View>
			<Label>Service areas</Label>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
				{KOZHIKODE_AREAS.map((a) => (
					<Chip key={a} label={a} selected={serviceAreas.includes(a)} onPress={() => setServiceAreas((l) => toggle(l, a))} />
				))}
			</View>
		</Screen>
	);
}

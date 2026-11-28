import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { partnerApi } from '@/api/client';
import { Badge, Body, Button, Card, CategoryIcon, Chip, Field, Label, Row, Screen, Stepper, Subtitle, Title } from '@/components/ui';
import { COMMISSION_RATE, documentsFor, KOZHIKODE_AREAS, SERVICE_TEMPLATES } from '@/data/seed';
import { usePartnerStore } from '@/store/usePartnerStore';
import { radius, space, usePalette } from '@/theme';
import {
	type KycDocument,
	type PartnerProfile,
	type PartnerService,
	type ProviderType,
	SERVICE_CATEGORIES,
	type ServiceCategory
} from '@/types/domain';
import { formatINR, isValidEmail, isValidIfsc, maskAccount, randomId, slugify } from '@/utils/format';

const STEPS = ['Partner type', 'Business details', 'Services & areas', 'Starter services', 'KYC & bank', 'Review'] as const;

export default function Register() {
	const c = usePalette();
	const phone = usePartnerStore((s) => s.phone) ?? '';
	const completeRegistration = usePartnerStore((s) => s.completeRegistration);
	const signOut = usePartnerStore((s) => s.signOut);

	const [step, setStep] = useState(0);
	const [submitting, setSubmitting] = useState(false);

	// Step 0
	const [providerType, setProviderType] = useState<ProviderType | null>(null);
	// Step 1
	const [businessName, setBusinessName] = useState('');
	const [ownerName, setOwnerName] = useState('');
	const [email, setEmail] = useState('');
	const [staffCount, setStaffCount] = useState('');
	const [experienceYears, setExperienceYears] = useState('');
	const [gstin, setGstin] = useState('');
	const [licenseNo, setLicenseNo] = useState('');
	// Step 2
	const [categories, setCategories] = useState<ServiceCategory[]>([]);
	const [baseLocation, setBaseLocation] = useState('');
	const [serviceAreas, setServiceAreas] = useState<string[]>([]);
	// Step 3
	const [pickedTemplates, setPickedTemplates] = useState<string[]>([]);
	// Step 4
	const [documents, setDocuments] = useState<KycDocument[]>([]);
	const [uploading, setUploading] = useState<string | null>(null);
	const [accountHolder, setAccountHolder] = useState('');
	const [accountNumber, setAccountNumber] = useState('');
	const [ifsc, setIfsc] = useState('');

	const isAgency = providerType === 'Agency';
	const templates = useMemo(() => categories.flatMap((cat) => SERVICE_TEMPLATES[cat]), [categories]);

	const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

	const canContinue = [
		providerType !== null,
		businessName.trim().length >= 3 &&
			ownerName.trim().length >= 2 &&
			(email === '' || isValidEmail(email)) &&
			(isAgency ? Number(staffCount) > 0 : experienceYears !== ''),
		categories.length > 0 && baseLocation !== '' && serviceAreas.length > 0,
		pickedTemplates.length > 0,
		documents.every((d) => !d.required || d.uploaded) && accountHolder.trim().length > 2 && accountNumber.length >= 9 && isValidIfsc(ifsc),
		true
	][step];

	const next = () => {
		if (step === 2) {
			// Rebuild document checklist and starter services for the chosen categories.
			const docs = documentsFor(providerType!, categories);
			setDocuments((prev) => docs.map((d) => ({ ...d, uploaded: prev.find((p) => p.kind === d.kind)?.uploaded ?? false })));
			setPickedTemplates((prev) => {
				const valid = prev.filter((n) => templates.some((t) => t.name === n));
				return valid.length ? valid : categories.map((cat) => SERVICE_TEMPLATES[cat][0].name);
			});
			if (!accountHolder) setAccountHolder(businessName);
		}
		setStep((s) => Math.min(s + 1, STEPS.length - 1));
	};

	const back = () => {
		if (step === 0) {
			Alert.alert('Leave registration?', 'You will be signed out.', [
				{ text: 'Stay', style: 'cancel' },
				{ text: 'Sign out', style: 'destructive', onPress: signOut }
			]);
		} else setStep((s) => s - 1);
	};

	const upload = async (kind: KycDocument['kind']) => {
		// Production: open expo-document-picker / expo-image-picker and upload the file.
		setUploading(kind);
		try {
			await partnerApi.uploadDocument(kind);
			setDocuments((docs) => docs.map((d) => (d.kind === kind ? { ...d, uploaded: true } : d)));
		} finally {
			setUploading(null);
		}
	};

	const submit = async () => {
		setSubmitting(true);
		try {
			const profile: PartnerProfile = {
				id: randomId('PTR'),
				phone,
				providerType: providerType!,
				businessName: businessName.trim(),
				ownerName: ownerName.trim(),
				email: email.trim(),
				baseLocation,
				serviceAreas,
				categories,
				staffCount: isAgency ? Number(staffCount) : undefined,
				gstin: isAgency && gstin ? gstin.toUpperCase() : undefined,
				experienceYears: !isAgency ? Number(experienceYears) : undefined,
				licenseNo: licenseNo || undefined,
				documents,
				bank: { accountHolder: accountHolder.trim(), accountNumber, ifsc: ifsc.toUpperCase() },
				verificationStatus: 'pending',
				rating: 0,
				joinedAt: new Date().toISOString()
			};
			const services: PartnerService[] = templates
				.filter((t) => pickedTemplates.includes(t.name))
				.map((t) => ({ ...t, id: `${slugify(t.name)}-${profile.id.toLowerCase()}`, active: true, availableToday: true, rating: 0, reviews: 0 }));
			const saved = await partnerApi.submitRegistration(profile);
			completeRegistration(saved, services);
		} catch (e) {
			Alert.alert('Submission failed', (e as Error).message);
			setSubmitting(false);
		}
	};

	return (
		<Screen
			edges={['top', 'bottom']}
			footer={
				<Row gap={space.md}>
					<Button title="Back" variant="outline" onPress={back} style={{ flex: 1 }} />
					{step < STEPS.length - 1 ? (
						<Button title="Continue" icon="arrow-forward" onPress={next} disabled={!canContinue} style={{ flex: 2 }} />
					) : (
						<Button title="Submit for verification" variant="accent" icon="shield-checkmark-outline" onPress={submit} loading={submitting} style={{ flex: 2 }} />
					)}
				</Row>
			}
		>
			<Row style={{ justifyContent: 'space-between' }}>
				<Label>
					Step {step + 1} of {STEPS.length} · {STEPS[step]}
				</Label>
				<Stepper steps={STEPS.length} current={step} />
			</Row>

			{step === 0 && (
				<>
					<Title accent="partner?">What kind of</Title>
					<Subtitle>This decides which details and documents we ask for.</Subtitle>
					{(
						[
							{ type: 'Agency', icon: 'business-outline', title: 'Service agency', text: 'A registered business with a team, e.g. cleaning crews, AC service centres, plumbing syndicates.' },
							{ type: 'Individual', icon: 'person-outline', title: 'Individual professional', text: 'An independent electrician, plumber, technician or cleaner working on your own.' }
						] as const
					).map((o) => {
						const selected = providerType === o.type;
						return (
							<Card key={o.type} onPress={() => setProviderType(o.type)} style={{ borderColor: selected ? c.accent : c.border, borderWidth: selected ? 2 : 1 }}>
								<Row gap={14}>
									<View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: selected ? c.accentSoft : c.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
										<Ionicons name={o.icon} size={24} color={selected ? c.accentStrong : c.textMuted} />
									</View>
									<View style={{ flex: 1 }}>
										<Body bold size={16}>{o.title}</Body>
										<Body muted size={12}>{o.text}</Body>
									</View>
									<Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.accentStrong : c.textMuted} />
								</Row>
							</Card>
						);
					})}
				</>
			)}

			{step === 1 && (
				<>
					<Title>{isAgency ? 'Agency details' : 'About you'}</Title>
					<Subtitle>Customers see your business name and rating in the KozhiCare app.</Subtitle>
					<Field label={isAgency ? 'Agency name' : 'Display name'} icon="storefront-outline" value={businessName} onChangeText={setBusinessName} placeholder={isAgency ? 'Malabar Deep Cleaners' : 'Rajan K. (Master Electrician)'} />
					<Field label={isAgency ? 'Owner / manager name' : 'Full legal name'} icon="person-outline" value={ownerName} onChangeText={setOwnerName} placeholder="Full name as on Aadhaar" />
					<Field label="Email (optional)" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="you@business.com" error={email && !isValidEmail(email) ? 'Enter a valid email' : undefined} />
					{isAgency ? (
						<>
							<Field label="Number of staff" icon="people-outline" value={staffCount} onChangeText={(t) => setStaffCount(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="e.g. 12" />
							<Field label="GSTIN (optional)" icon="receipt-outline" value={gstin} onChangeText={setGstin} autoCapitalize="characters" placeholder="32ABCDE1234F1Z5" maxLength={15} />
						</>
					) : (
						<Field label="Years of experience" icon="ribbon-outline" value={experienceYears} onChangeText={(t) => setExperienceYears(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" placeholder="e.g. 8" />
					)}
					<Field label="Trade licence no. (optional)" icon="document-outline" value={licenseNo} onChangeText={setLicenseNo} placeholder="e.g. KSEB licence number" autoCapitalize="characters" />
				</>
			)}

			{step === 2 && (
				<>
					<Title>Services & areas</Title>
					<Subtitle>Pick what you offer and where in Kozhikode you’ll travel.</Subtitle>
					<Label>Categories</Label>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
						{SERVICE_CATEGORIES.map((cat) => (
							<Pressable
								key={cat}
								onPress={() => setCategories((l) => toggle(l, cat))}
								style={{ width: '48%', flexGrow: 1, padding: space.md, borderRadius: radius.md, borderWidth: categories.includes(cat) ? 2 : 1, borderColor: categories.includes(cat) ? c.accent : c.border, backgroundColor: c.surface, gap: 8 }}
							>
								<CategoryIcon category={cat} size={36} />
								<Body bold>{cat}</Body>
							</Pressable>
						))}
					</View>
					<Label>Base location</Label>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
						{KOZHIKODE_AREAS.map((a) => (
							<Chip
								key={a}
								label={a}
								icon="home-outline"
								selected={baseLocation === a}
								onPress={() => {
									setBaseLocation(a);
									setServiceAreas((l) => (l.includes(a) ? l : [...l, a]));
								}}
							/>
						))}
					</View>
					<Label>Service areas ({serviceAreas.length})</Label>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
						{KOZHIKODE_AREAS.map((a) => (
							<Chip key={a} label={a} selected={serviceAreas.includes(a)} onPress={() => setServiceAreas((l) => toggle(l, a))} />
						))}
					</View>
				</>
			)}

			{step === 3 && (
				<>
					<Title>Starter services</Title>
					<Subtitle>We’ve pre-filled popular services from the KozhiCare catalogue. You can edit prices and add your own later.</Subtitle>
					{templates.map((t) => {
						const on = pickedTemplates.includes(t.name);
						return (
							<Card key={t.name} onPress={() => setPickedTemplates((l) => toggle(l, t.name))} style={{ borderColor: on ? c.accent : c.border, borderWidth: on ? 2 : 1 }}>
								<Row gap={12}>
									<CategoryIcon category={t.category} />
									<View style={{ flex: 1 }}>
										<Body bold>{t.name}</Body>
										<Body muted size={12}>
											{formatINR(t.price)} · {t.duration}
										</Body>
									</View>
									<Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.accentStrong : c.textMuted} />
								</Row>
							</Card>
						);
					})}
				</>
			)}

			{step === 4 && (
				<>
					<Title>KYC & payouts</Title>
					<Subtitle>Documents are reviewed by the KozhiCare team, usually within 24 hours.</Subtitle>
					<Card style={{ gap: 4, paddingVertical: space.sm }}>
						{documents.map((d) => (
							<Row key={d.kind} style={{ paddingVertical: 10 }} gap={12}>
								<Ionicons name={d.uploaded ? 'checkmark-circle' : 'document-attach-outline'} size={22} color={d.uploaded ? c.success : c.textMuted} />
								<View style={{ flex: 1 }}>
									<Body bold size={13}>{d.label}</Body>
									<Body muted size={11}>{d.required ? 'Required' : 'Optional'}</Body>
								</View>
								{d.uploaded ? (
									<Badge label="Uploaded" tone="success" />
								) : (
									<Button title="Upload" variant="outline" onPress={() => upload(d.kind)} loading={uploading === d.kind} style={{ minHeight: 36, paddingHorizontal: 14 }} />
								)}
							</Row>
						))}
					</Card>
					<Label>Bank account for payouts</Label>
					<Field icon="person-circle-outline" value={accountHolder} onChangeText={setAccountHolder} placeholder="Account holder name" />
					<Field icon="card-outline" value={accountNumber} onChangeText={(t) => setAccountNumber(t.replace(/\D/g, '').slice(0, 18))} keyboardType="number-pad" placeholder="Account number" />
					<Field icon="git-branch-outline" value={ifsc} onChangeText={(t) => setIfsc(t.toUpperCase())} autoCapitalize="characters" placeholder="IFSC (e.g. HDFC0001234)" maxLength={11} error={ifsc.length === 11 && !isValidIfsc(ifsc) ? 'Invalid IFSC code' : undefined} />
				</>
			)}

			{step === 5 && (
				<>
					<Title>Review</Title>
					<Subtitle>Check everything before submitting. You can edit details later from your profile.</Subtitle>
					<Card style={{ gap: 10 }}>
						<ReviewRow label="Partner type" value={providerType ?? ''} />
						<ReviewRow label={isAgency ? 'Agency' : 'Name'} value={businessName} />
						<ReviewRow label="Owner" value={ownerName} />
						<ReviewRow label="Mobile" value={`+91 ${phone}`} />
						{isAgency ? <ReviewRow label="Staff" value={staffCount} /> : <ReviewRow label="Experience" value={`${experienceYears} yrs`} />}
						<ReviewRow label="Categories" value={categories.join(', ')} />
						<ReviewRow label="Base" value={baseLocation} />
						<ReviewRow label="Areas" value={serviceAreas.join(', ')} />
						<ReviewRow label="Services" value={`${pickedTemplates.length} selected`} />
						<ReviewRow label="Documents" value={`${documents.filter((d) => d.uploaded).length}/${documents.length} uploaded`} />
						<ReviewRow label="Payout account" value={`${maskAccount(accountNumber)} · ${ifsc}`} />
					</Card>
					<Text style={{ color: c.textMuted, fontSize: 12, textAlign: 'center' }}>
						By submitting you agree to the KozhiCare Partner terms and the {Math.round(COMMISSION_RATE * 100)}% platform commission on completed jobs.
					</Text>
				</>
			)}
		</Screen>
	);
}

function ReviewRow({ label, value }: { label: string; value: string }) {
	return (
		<Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }} gap={16}>
			<Body muted size={13}>{label}</Body>
			<View style={{ flex: 1, alignItems: 'flex-end' }}>
				<Body bold size={13}>{value}</Body>
			</View>
		</Row>
	);
}

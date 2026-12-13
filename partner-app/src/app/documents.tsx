import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';

import { partnerApi } from '@/api/client';
import { Badge, Body, Button, Card, InfoRow, Label, PreviewNotice, Row, Screen, Subtitle } from '@/components/ui';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import type { DocumentKind } from '@/types/domain';
import { showMessage } from '@/utils/dialog';
import { maskAccount } from '@/utils/format';

export default function Documents() {
	const c = usePalette();
	const profile = usePartnerStore((s) => s.profile)!;
	const updateProfile = usePartnerStore((s) => s.updateProfile);
	const [uploading, setUploading] = useState<DocumentKind | null>(null);

	const upload = async (kind: DocumentKind) => {
		// Production: pick a file with expo-document-picker / expo-image-picker first.
		setUploading(kind);
		try {
			await partnerApi.uploadDocument(kind);
			const latest = usePartnerStore.getState().profile!;
			updateProfile({ documents: latest.documents.map((d) => (d.kind === kind ? { ...d, uploaded: true } : d)) });
		} catch (e) {
			showMessage('Not available yet', (e as Error).message);
		} finally {
			setUploading(null);
		}
	};

	return (
		<Screen edges={['bottom']}>
			<Subtitle>Need verifies every partner before they can receive bookings. This keeps customers safe and builds trust in your business.</Subtitle>
			<PreviewNotice text="Uploading documents from the app is coming soon. The Need team checks them with you for now." />
			<Card style={{ paddingVertical: space.sm }}>
				{profile.documents.map((d, i) => (
					<Row key={d.kind} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }} gap={12}>
						<Ionicons name={d.uploaded ? 'checkmark-circle' : 'document-attach-outline'} size={22} color={d.uploaded ? c.success : c.textMuted} />
						<View style={{ flex: 1 }}>
							<Body bold size={14}>{d.label}</Body>
							<Body muted size={11}>{d.required ? 'Required' : 'Optional'}</Body>
						</View>
						{d.uploaded ? (
							<Badge label="Checked" tone="success" />
						) : (
							<Button title="Upload" variant="outline" onPress={() => upload(d.kind)} loading={uploading === d.kind} style={{ minHeight: 36, paddingHorizontal: 14 }} />
						)}
					</Row>
				))}
			</Card>
			<Label>Payout account</Label>
			<Card style={{ paddingVertical: space.xs }}>
				<InfoRow icon="person-circle-outline" label="Account holder" value={profile.bank.accountHolder} />
				<InfoRow icon="card-outline" label="Account" value={profile.bank.accountNumber ? maskAccount(profile.bank.accountNumber) : 'Not added in the app yet'} />
				<InfoRow icon="git-branch-outline" label="IFSC" value={profile.bank.ifsc || '—'} />
			</Card>
			{profile.gstin ? <Body muted size={12}>GSTIN {profile.gstin}</Body> : null}
			{profile.licenseNo ? <Body muted size={12}>Licence {profile.licenseNo}</Body> : null}
		</Screen>
	);
}

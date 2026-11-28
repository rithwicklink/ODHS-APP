import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { partnerApi } from '@/api/client';
import { Badge, Body, Button, Card, Row, Screen, SectionHeader, StatTile, Subtitle, Title } from '@/components/ui';
import { COMMISSION_RATE } from '@/data/seed';
import { summarizeEarnings } from '@/store/selectors';
import { usePartnerStore } from '@/store/usePartnerStore';
import { space, usePalette } from '@/theme';
import { formatDate, formatINR, maskAccount, randomId } from '@/utils/format';

export default function Earnings() {
	const c = usePalette();
	const jobs = usePartnerStore((s) => s.jobs);
	const payouts = usePartnerStore((s) => s.payouts);
	const bank = usePartnerStore((s) => s.profile!.bank);
	const addPayout = usePartnerStore((s) => s.addPayout);
	const [withdrawing, setWithdrawing] = useState(false);

	const e = summarizeEarnings(jobs, payouts);
	const max = Math.max(1, ...e.last7Days.map((d) => d.amount));

	const withdraw = async () => {
		setWithdrawing(true);
		try {
			const { reference } = await partnerApi.requestPayout(e.withdrawable);
			addPayout({ id: randomId('po'), amount: e.withdrawable, date: new Date().toISOString(), status: 'Processing', reference });
			Alert.alert('Payout requested', `${formatINR(e.withdrawable)} will reach ${maskAccount(bank.accountNumber)} within 1 working day.`);
		} catch (err) {
			Alert.alert('Payout failed', (err as Error).message);
		} finally {
			setWithdrawing(false);
		}
	};

	return (
		<Screen>
			<Title>Earnings</Title>
			<Subtitle>Amounts shown after the {Math.round(COMMISSION_RATE * 100)}% KozhiCare commission.</Subtitle>

			<Card style={{ backgroundColor: c.inverseBg, borderColor: 'transparent', gap: space.sm }}>
				<Text style={{ color: c.inverseText, opacity: 0.7, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' }}>Available to withdraw</Text>
				<Text style={{ color: c.inverseText, fontSize: 34, fontWeight: '900', letterSpacing: -1 }}>{formatINR(e.withdrawable)}</Text>
				<Text style={{ color: c.inverseText, opacity: 0.7, fontSize: 12 }}>
					To {bank.accountHolder} · {maskAccount(bank.accountNumber)}
				</Text>
				<Button title="Withdraw to bank" variant="accent" icon="arrow-up-circle-outline" onPress={withdraw} disabled={e.withdrawable <= 0} loading={withdrawing} style={{ marginTop: space.sm }} />
			</Card>

			<Row gap={space.md}>
				<StatTile icon="today-outline" label="Today" value={formatINR(e.today)} />
				<StatTile icon="calendar-outline" label="Last 7 days" value={formatINR(e.week)} />
			</Row>
			<Row gap={space.md}>
				<StatTile icon="trophy-outline" label="Lifetime" value={formatINR(e.lifetime)} tone={c.success} />
				<StatTile icon="cash-outline" label="Cash collected" value={formatINR(e.cashInHand)} tone={c.info} />
			</Row>

			<SectionHeader title="This week" />
			<Card>
				<Row style={{ alignItems: 'flex-end', justifyContent: 'space-between', height: 140 }} gap={8}>
					{e.last7Days.map((d, i) => (
						<View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
							<Text style={{ color: c.textMuted, fontSize: 9, fontWeight: '700' }}>{d.amount ? `${Math.round(d.amount / 100) / 10}k` : ''}</Text>
							<View
								accessibilityLabel={`${d.label}: ${formatINR(d.amount)}`}
								style={{ width: '100%', height: Math.max(4, (d.amount / max) * 100), borderRadius: 6, backgroundColor: i === 6 ? c.accent : c.surfaceMuted }}
							/>
							<Text style={{ color: i === 6 ? c.text : c.textMuted, fontSize: 11, fontWeight: '800' }}>{d.label}</Text>
						</View>
					))}
				</Row>
			</Card>

			<SectionHeader title="Payout history" />
			{payouts.length === 0 ? (
				<Body muted>No payouts yet.</Body>
			) : (
				<Card style={{ paddingVertical: space.sm }}>
					{payouts.map((p, i) => (
						<Row key={p.id} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }} gap={12}>
							<View style={{ flex: 1 }}>
								<Body bold>{formatINR(p.amount)}</Body>
								<Body muted size={12}>
									{formatDate(p.date)} · {p.reference}
								</Body>
							</View>
							<Badge label={p.status} tone={p.status === 'Paid' ? 'success' : 'accent'} />
						</Row>
					))}
				</Card>
			)}
		</Screen>
	);
}

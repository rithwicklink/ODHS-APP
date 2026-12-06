import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';

import { partnerApi } from '@/api/client';
import { Body, Button, Field, OtpInput, Row, Screen, Stepper, Subtitle, Title } from '@/components/ui';
import { DEMO_PHONE } from '@/data/seed';
import { usePartnerStore } from '@/store/usePartnerStore';
import { usePalette } from '@/theme';
import { formatPhone, isValidPhone } from '@/utils/format';

export default function Login() {
	const c = usePalette();
	const signIn = usePartnerStore((s) => s.signIn);
	const loadDemoAccount = usePartnerStore((s) => s.loadDemoAccount);

	const [step, setStep] = useState<'phone' | 'otp'>('phone');
	const [phone, setPhone] = useState('');
	const [otp, setOtp] = useState('');
	const [loading, setLoading] = useState(false);

	const sendOtp = async () => {
		setLoading(true);
		try {
			await partnerApi.sendOtp(phone);
			setOtp('');
			setStep('otp');
		} catch (e) {
			Alert.alert('Could not send OTP', (e as Error).message);
		} finally {
			setLoading(false);
		}
	};

	const verify = async () => {
		setLoading(true);
		try {
			const { token, isNewPartner } = await partnerApi.verifyOtp(phone, otp);
			signIn(phone, token);
			if (isNewPartner) {
				router.replace('/register');
			} else {
				// Existing partner: the root guard switches to the tabs once a profile exists.
				loadDemoAccount();
			}
		} catch (e) {
			Alert.alert('Verification failed', (e as Error).message);
		} finally {
			setLoading(false);
		}
	};

	return (
		<Screen edges={['top', 'bottom']}>
			<Pressable onPress={() => (step === 'otp' ? setStep('phone') : router.back())} hitSlop={10}>
				<Text style={{ color: c.textMuted, fontWeight: '700' }}>← Back</Text>
			</Pressable>
			<Stepper steps={2} current={step === 'phone' ? 0 : 1} />

			{step === 'phone' ? (
				<>
					<Title accent="Portal">Partner</Title>
					<Subtitle>Enter the mobile number you use for your business. We’ll send a 4-digit code.</Subtitle>
					<Field
						label="Mobile number"
						icon="call-outline"
						prefix="+91"
						value={phone}
						onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
						keyboardType="phone-pad"
						placeholder="98765 43210"
						maxLength={10}
						autoFocus
						error={phone.length === 10 && !isValidPhone(phone) ? 'Enter a valid Indian mobile number' : undefined}
					/>
					<Button title={loading ? 'Sending OTP…' : 'Send OTP'} variant="accent" icon="arrow-forward" onPress={sendOtp} disabled={!isValidPhone(phone)} loading={loading} />
					<Row style={{ justifyContent: 'center' }}>
						<Pressable onPress={() => setPhone(DEMO_PHONE)} hitSlop={8}>
							<Body muted size={12}>
								Just exploring? Tap to use the demo agency account ({formatPhone(DEMO_PHONE)})
							</Body>
						</Pressable>
					</Row>
				</>
			) : (
				<>
					<Title>Enter OTP</Title>
					<Subtitle>Code sent to {formatPhone(phone)}. In this demo, any 4 digits work.</Subtitle>
					<OtpInput value={otp} onChange={setOtp} />
					<Button title={loading ? 'Verifying…' : 'Verify & continue'} icon="arrow-forward" onPress={verify} disabled={otp.length !== 4} loading={loading} />
					<Button title="Resend code" variant="ghost" onPress={sendOtp} disabled={loading} />
				</>
			)}
		</Screen>
	);
}

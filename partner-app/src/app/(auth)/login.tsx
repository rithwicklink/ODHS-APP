import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { partnerApi } from '@/api/client';
import { ApiError } from '@/api/http';
import { finishSignIn } from '@/api/session';
import { Body, Button, Field, OtpInput, Row, Screen, Subtitle, Title } from '@/components/ui';
import { space, usePalette } from '@/theme';
import { formatPhone, isValidPhone } from '@/utils/format';

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.');

export default function Login() {
	const c = usePalette();
	const [step, setStep] = useState<'start' | 'code'>('start');
	const [phone, setPhone] = useState('');
	const [code, setCode] = useState('');
	const [busy, setBusy] = useState<'google' | 'send' | 'verify' | null>(null);
	const [error, setError] = useState<string | null>(null);

	const google = async () => {
		setBusy('google');
		setError(null);
		try {
			const auth = await partnerApi.signInWithGoogle();
			if (auth) await finishSignIn(auth); // the root layout then shows the right screen
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(null);
		}
	};

	const sendCode = async () => {
		setBusy('send');
		setError(null);
		try {
			await partnerApi.sendOtp(phone);
			setCode('');
			setStep('code');
		} catch (e) {
			setError(message(e));
		} finally {
			setBusy(null);
		}
	};

	const verify = async () => {
		setBusy('verify');
		setError(null);
		try {
			await finishSignIn(await partnerApi.verifyOtp(phone, code));
		} catch (e) {
			setError(e instanceof ApiError && e.code === 'otp_invalid' ? `Wrong code. ${e.extra.attemptsLeft ?? ''} tries left.` : message(e));
			setCode('');
		} finally {
			setBusy(null);
		}
	};

	if (step === 'code') {
		return (
			<Screen edges={['top', 'bottom']}>
				<Pressable onPress={() => setStep('start')} hitSlop={10}>
					<Text style={{ color: c.textMuted, fontWeight: '700' }}>← Back</Text>
				</Pressable>
				<Title>Enter code</Title>
				<Subtitle>
					Test sign-in for {formatPhone(phone)}. SMS isn’t live yet: use the test code from the Need team (it is also printed in the server log).
				</Subtitle>
				<OtpInput value={code} onChange={setCode} />
				{error ? <ErrorText text={error} /> : null}
				<Button title="Verify & sign in" icon="arrow-forward" onPress={verify} disabled={code.length !== 4} loading={busy === 'verify'} />
				<Button title="Send a new code" variant="ghost" onPress={sendCode} disabled={busy !== null} />
			</Screen>
		);
	}

	return (
		<Screen edges={['top', 'bottom']}>
			<Pressable onPress={() => router.back()} hitSlop={10}>
				<Text style={{ color: c.textMuted, fontWeight: '700' }}>← Back</Text>
			</Pressable>
			<Title accent="Portal">Partner</Title>
			<Subtitle>Sign in with the Google account linked to your Need partner business.</Subtitle>

			<Button title="Continue with Google" icon="logo-google" variant="primary" onPress={google} loading={busy === 'google'} disabled={busy !== null} />
			{error ? <ErrorText text={error} /> : null}

			<Row gap={space.md} style={{ marginVertical: space.sm }}>
				<View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
				<Body muted size={12}>
					or test sign-in
				</Body>
				<View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
			</Row>

			<Field
				label="Mobile number"
				icon="call-outline"
				prefix="+91"
				value={phone}
				onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
				keyboardType="phone-pad"
				placeholder="70000 00003"
				maxLength={10}
				error={phone.length === 10 && !isValidPhone(phone) ? 'Enter a valid Indian mobile number' : undefined}
			/>
			<Button title="Get test code" variant="outline" icon="key-outline" onPress={sendCode} disabled={!isValidPhone(phone) || busy !== null} loading={busy === 'send'} />
			<Row gap={6} style={{ alignItems: 'flex-start' }}>
				<Ionicons name="information-circle-outline" size={15} color={c.textMuted} />
				<View style={{ flex: 1 }}>
					<Body muted size={12}>
						For testing only, until SMS is set up. It is switched off on the live server.
					</Body>
				</View>
			</Row>
		</Screen>
	);
}

function ErrorText({ text }: { text: string }) {
	const c = usePalette();
	return <Text style={{ color: c.danger, fontSize: 13, fontWeight: '600' }}>{text}</Text>;
}

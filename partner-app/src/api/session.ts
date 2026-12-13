import { type AuthResponse, partnerApi, toProfile, toServices } from '@/api/client';
import { ApiError } from '@/api/http';
import { usePartnerStore } from '@/store/usePartnerStore';

/** Save the tokens from a sign-in, then find out whether this account has a partner business. */
export async function finishSignIn(auth: AuthResponse): Promise<void> {
	usePartnerStore.getState().setTokens(auth.accessToken, auth.refreshToken);
	try {
		await loadAccount();
	} catch (e) {
		usePartnerStore.getState().signOut();
		throw e;
	}
}

/** Refresh the partner's business details (verification status, team, services). */
export async function loadAccount(): Promise<void> {
	const { setAccount } = usePartnerStore.getState();
	try {
		const me = await partnerApi.getMe();
		setAccount('partner', { profile: toProfile(me), services: toServices(me), team: me.team });
	} catch (e) {
		if (e instanceof ApiError && e.code === 'not_a_partner') {
			setAccount('not_partner');
			return;
		}
		throw e;
	}
}

/** Sign out on the server (ends this device's session) and on the phone. */
export async function signOut(): Promise<void> {
	const { refreshToken, signOut: clear } = usePartnerStore.getState();
	await partnerApi.logout(refreshToken);
	clear();
}

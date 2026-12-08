/** Sign-in endpoints of the Need API (/v1/auth). */
import { API_BASE_URL, apiRequest, type TokenPair } from './client';

/** Identifies this app to the API; the refresh token comes back as a cookie. */
export const CLIENT_APP = 'customer_web';

export interface User {
	id: string;
	fullName: string | null;
	email: string | null;
	phone: string | null;
	avatarUrl: string | null;
	gender: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
	/** False for a number typed in during setup (no SMS code yet); true after an OTP sign-in. */
	phoneVerified: boolean;
}

export interface AuthResponse extends TokenPair {
	user: User;
	isNewUser: boolean;
	/** True until the user has a verified phone number (needed before booking). */
	needsPhone: boolean;
	/** True until name, mobile number and an address are saved (setup screen). */
	needsOnboarding: boolean;
	hasPartner: boolean;
}

export interface OtpSent {
	expiresIn: number;
	resendAfter: number;
}

/**
 * Where to send the browser to start Google sign-in. Google returns the user
 * to `returnTo` with `?code=` (or `?error=`). The API only accepts
 * `returnTo` addresses listed in its ALLOWED_REDIRECTS setting.
 */
export function googleSignInUrl(returnTo: string): string {
	const params = new URLSearchParams({ app: CLIENT_APP, redirect: returnTo });
	return `${API_BASE_URL}/auth/google/login?${params}`;
}

export const exchangeCode = (code: string) => apiRequest<AuthResponse>('/auth/exchange', { body: { code } });

export const sendOtp = (phone: string) => apiRequest<OtpSent>('/auth/otp/send', { body: { phone } });

export const verifyOtp = (phone: string, code: string) =>
	apiRequest<AuthResponse>('/auth/otp/verify', { body: { phone, code, app: CLIENT_APP } });

export const logout = () => apiRequest<null>('/auth/logout', { method: 'POST' });

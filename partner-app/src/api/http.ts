/**
 * HTTP client for the Need API (FastAPI, `../backend`).
 *
 * - Base URL: `expo.extra.apiBaseUrl` in app.json when set. Otherwise, during
 *   development, the computer running `npx expo start` on port 8000, so a phone
 *   with Expo Go on the same Wi-Fi reaches the backend on your PC.
 * - Sends the access token and renews it once with the refresh token when it
 *   has expired (401). If that fails too, the partner is signed out.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { usePartnerStore } from '@/store/usePartnerStore';

function defaultApiBase(): string {
	const configured = (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl;
	if (configured) return configured.replace(/\/$/, '');
	// hostUri is "192.168.1.20:8081" when the app was opened from the Expo dev server
	const devHost = Constants.expoConfig?.hostUri?.split(':')[0];
	if (devHost) return `http://${devHost}:8000/v1`;
	if (Platform.OS === 'web' && typeof window !== 'undefined') return `http://${window.location.hostname}:8000/v1`;
	return 'http://localhost:8000/v1';
}

export const API_BASE_URL = defaultApiBase();

/** An error answer from the API: `{"error": {"code", "message", ...extra}}`. */
export class ApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		readonly extra: Record<string, unknown> = {}
	) {
		super(message);
	}
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface RequestOptions {
	method?: Method;
	body?: unknown;
	/** Send the access token (default true). */
	auth?: boolean;
}

let refreshing: Promise<boolean> | null = null;

/** Swap the refresh token for a new pair. Only one refresh runs at a time. */
async function refreshTokens(): Promise<boolean> {
	const { refreshToken, setTokens } = usePartnerStore.getState();
	if (!refreshToken) return false;
	refreshing ??= (async () => {
		try {
			const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ refreshToken })
			});
			if (!res.ok) return false;
			const body = (await res.json()) as { accessToken: string; refreshToken: string | null };
			setTokens(body.accessToken, body.refreshToken ?? refreshToken);
			return true;
		} catch {
			return false;
		} finally {
			refreshing = null;
		}
	})();
	return refreshing;
}

async function send(path: string, { method = 'GET', body, auth = true }: RequestOptions): Promise<Response> {
	const headers: Record<string, string> = { Accept: 'application/json' };
	if (body !== undefined) headers['Content-Type'] = 'application/json';
	const token = usePartnerStore.getState().accessToken;
	if (auth && token) headers.Authorization = `Bearer ${token}`;
	try {
		return await fetch(`${API_BASE_URL}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
	} catch {
		throw new ApiError(0, 'network_error', `Can't reach the Need server (${API_BASE_URL}). Check that it is running and that your phone is on the same Wi-Fi.`);
	}
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
	let res = await send(path, options);
	if (res.status === 401 && options.auth !== false && usePartnerStore.getState().refreshToken) {
		if (await refreshTokens()) {
			res = await send(path, options);
		} else {
			usePartnerStore.getState().signOut();
			throw new ApiError(401, 'session_expired', 'Your session has ended. Please sign in again.');
		}
	}
	if (res.status === 204) return undefined as T;
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		const err = (data as { error?: { code?: string; message?: string } & Record<string, unknown> } | null)?.error;
		if (err) {
			const { code, message, ...extra } = err;
			throw new ApiError(res.status, code ?? 'error', message ?? 'Something went wrong', extra);
		}
		const detail = (data as { detail?: { msg?: string }[] } | null)?.detail;
		throw new ApiError(res.status, 'error', detail?.[0]?.msg ?? `Request failed (${res.status})`);
	}
	return data as T;
}

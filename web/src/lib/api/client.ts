/**
 * Thin client for the Need backend API.
 *
 * - The access token (15 min) is kept in memory only, never in storage.
 * - The refresh token is an httpOnly cookie set by the API, so every request is
 *   sent with `credentials: 'include'` and page scripts never see it.
 * - Requests marked `auth: true` get the access token, renewed automatically
 *   when it is about to expire or the API answers 401.
 */
import { PUBLIC_API_BASE_URL } from '$app/env/public';

export const API_BASE_URL = PUBLIC_API_BASE_URL;

export class ApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		/** Extra fields from the API error, e.g. `attemptsLeft`, `retryAfter`. */
		readonly details: Record<string, unknown> = {}
	) {
		super(message);
		this.name = 'ApiError';
	}
}

export interface TokenPair {
	accessToken: string;
	tokenType: 'bearer';
	expiresIn: number;
	/** Always null for the web app: the refresh token is in an httpOnly cookie. */
	refreshToken: string | null;
}

let accessToken: string | null = null;
let accessTokenExpiresAt = 0;
let refreshing: Promise<boolean> | null = null;

export function setAccessToken(pair: Pick<TokenPair, 'accessToken' | 'expiresIn'>): void {
	accessToken = pair.accessToken;
	accessTokenExpiresAt = Date.now() + pair.expiresIn * 1000;
}

export function clearAccessToken(): void {
	accessToken = null;
	accessTokenExpiresAt = 0;
}

async function send(path: string, init: RequestInit): Promise<Response> {
	try {
		return await fetch(`${API_BASE_URL}${path}`, { ...init, credentials: 'include' });
	} catch {
		throw new ApiError(0, 'network_error', 'Could not reach the server. Check your connection and try again.');
	}
}

async function toApiError(response: Response): Promise<ApiError> {
	try {
		const { error } = await response.json();
		if (error?.code) {
			const { code, message, ...details } = error;
			return new ApiError(response.status, code, message ?? 'Something went wrong', details);
		}
	} catch {
		// not a JSON error body
	}
	return new ApiError(response.status, 'http_error', 'Something went wrong. Please try again.');
}

/**
 * Get a new access token using the refresh cookie. Returns false when there is
 * no valid session. Only one refresh runs at a time, because each refresh
 * replaces the refresh token and a second one in parallel would be rejected.
 */
export function refreshAccessToken(): Promise<boolean> {
	refreshing ??= (async () => {
		try {
			for (let attempt = 0; attempt < 2; attempt++) {
				const response = await send('/auth/refresh', { method: 'POST' });
				if (response.ok) {
					setAccessToken(await response.json());
					return true;
				}
				if (response.status !== 401) throw await toApiError(response);
				// Another tab may have just replaced the cookie; try once more with the new one.
				if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 300));
			}
			clearAccessToken();
			return false;
		} finally {
			refreshing = null;
		}
	})();
	return refreshing;
}

interface RequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	body?: unknown;
	/** Send the access token (refreshing it first if needed). */
	auth?: boolean;
}

export async function apiRequest<T>(path: string, { method, body, auth = false }: RequestOptions = {}): Promise<T> {
	if (auth && (!accessToken || Date.now() > accessTokenExpiresAt - 30_000)) {
		await refreshAccessToken();
	}

	const attempt = () => {
		const headers: Record<string, string> = {};
		if (body !== undefined) headers['Content-Type'] = 'application/json';
		if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
		return send(path, {
			method: method ?? (body === undefined ? 'GET' : 'POST'),
			headers,
			body: body === undefined ? undefined : JSON.stringify(body)
		});
	};

	let response = await attempt();
	if (response.status === 401 && auth && (await refreshAccessToken())) {
		response = await attempt();
	}
	if (!response.ok) throw await toApiError(response);
	return (response.status === 204 ? null : await response.json()) as T;
}

/** A message that is safe to show to the user for any thrown value. */
export function errorMessage(error: unknown): string {
	return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

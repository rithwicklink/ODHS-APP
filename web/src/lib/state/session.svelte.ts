/**
 * Who is signed in. Used only in the browser (the signed-in pages have SSR
 * turned off), so this module-level state is never shared between visitors.
 *
 * After a page reload the access token is gone (it lives in memory), so
 * `restore()` gets a new one using the refresh cookie. The user's basic
 * profile is cached in localStorage so the UI can show it straight away;
 * the cookie decides whether the session is still valid.
 */
import { clearAccessToken, refreshAccessToken, setAccessToken } from '#lib/api/client.ts';
import { logout as apiLogout, type AuthResponse, type User } from '#lib/api/auth.ts';

const STORAGE_KEY = 'need.session';

interface Saved {
	user: User;
	needsPhone: boolean;
}

function readSaved(): Saved | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		return raw ? (JSON.parse(raw) as Saved) : null;
	} catch {
		return null;
	}
}

function writeSaved(saved: Saved | null): void {
	try {
		if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
		else localStorage.removeItem(STORAGE_KEY);
	} catch {
		// storage unavailable (private mode etc.): the session still works until reload
	}
}

class Session {
	user = $state<User | null>(null);
	needsPhone = $state(false);
	status = $state<'unknown' | 'signed_in' | 'signed_out'>('unknown');

	#restoring: Promise<boolean> | null = null;

	/** Store the result of a successful sign-in (OTP or Google). */
	signIn(response: AuthResponse): void {
		setAccessToken(response);
		this.user = response.user;
		this.needsPhone = response.needsPhone;
		this.status = 'signed_in';
		writeSaved({ user: response.user, needsPhone: response.needsPhone });
	}

	/** Resolve to true if the visitor has a valid session (checks the refresh cookie once). */
	restore(): Promise<boolean> {
		if (this.status === 'signed_in') return Promise.resolve(true);
		this.#restoring ??= (async () => {
			const saved = readSaved();
			if (!saved) {
				// Never signed in on this browser: no need to ask the server.
				this.status = 'signed_out';
				return false;
			}
			let ok = false;
			try {
				ok = await refreshAccessToken();
			} catch {
				ok = false;
			}
			if (ok) {
				this.user = saved.user;
				this.needsPhone = saved.needsPhone;
				this.status = 'signed_in';
			} else {
				this.#clear();
			}
			return ok;
		})().finally(() => {
			this.#restoring = null;
		});
		return this.#restoring;
	}

	async logout(): Promise<void> {
		try {
			await apiLogout();
		} catch {
			// signed out locally even if the server could not be reached
		} finally {
			this.#clear();
		}
	}

	#clear(): void {
		clearAccessToken();
		writeSaved(null);
		this.user = null;
		this.needsPhone = false;
		this.status = 'signed_out';
	}
}

export const session = new Session();

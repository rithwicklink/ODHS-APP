/**
 * Who is signed in. Used only in the browser (the signed-in pages have SSR
 * turned off), so this module-level state is never shared between visitors.
 *
 * After a page reload the access token is gone (it lives in memory), so
 * `restore()` gets a new one using the refresh cookie, then reloads the
 * profile from the API. The profile is also cached in localStorage so the UI
 * can show it straight away; the cookie decides whether the session is valid.
 */
import { clearAccessToken, refreshAccessToken, setAccessToken } from '#lib/api/client.ts';
import { logout as apiLogout, type AuthResponse, type User } from '#lib/api/auth.ts';
import { getMe, type Me } from '#lib/api/me.ts';

const STORAGE_KEY = 'need.session';

interface Saved {
	user: User;
	needsPhone: boolean;
	needsOnboarding: boolean;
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
	/** True until name, verified mobile number and an address are saved. */
	needsOnboarding = $state(false);
	status = $state<'unknown' | 'signed_in' | 'signed_out'>('unknown');

	#restoring: Promise<boolean> | null = null;

	/** Store the result of a successful sign-in (OTP or Google). */
	signIn(response: AuthResponse): void {
		setAccessToken(response);
		this.status = 'signed_in';
		this.#set(response.user, response.needsPhone, response.needsOnboarding);
	}

	/** Update the profile after it changed (e.g. a PATCH /me response). */
	update(me: Me): void {
		const { needsPhone, needsOnboarding, hasPartner: _, ...user } = me;
		this.#set(user, needsPhone, needsOnboarding);
	}

	/** Load the latest profile from the API (e.g. after adding the first address). */
	async reload(): Promise<void> {
		this.update(await getMe());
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
			if (!ok) {
				this.#clear();
				return false;
			}
			this.user = saved.user;
			this.needsPhone = saved.needsPhone;
			this.needsOnboarding = saved.needsOnboarding ?? false;
			this.status = 'signed_in';
			try {
				await this.reload(); // the cached copy may be out of date
			} catch {
				// keep the cached profile if it could not be loaded
			}
			return true;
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

	#set(user: User, needsPhone: boolean, needsOnboarding: boolean): void {
		this.user = user;
		this.needsPhone = needsPhone;
		this.needsOnboarding = needsOnboarding;
		writeSaved({ user, needsPhone, needsOnboarding });
	}

	#clear(): void {
		clearAccessToken();
		writeSaved(null);
		this.user = null;
		this.needsPhone = false;
		this.needsOnboarding = false;
		this.status = 'signed_out';
	}
}

export const session = new Session();

// Signed-in area: rendered in the browser only, and only for signed-in users.
import { redirect } from '@sveltejs/kit';
import { session } from '#lib/state/session.svelte.ts';

export const ssr = false;

export async function load() {
	if (!(await session.restore())) {
		redirect(307, '/');
	}
	// Name, mobile number and an address are needed before booking.
	if (session.needsOnboarding) {
		redirect(307, '/?onboarding=1');
	}
}

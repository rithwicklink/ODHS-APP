<!-- src/routes/auth/callback/+page.svelte
	Google sends the user back here (via the API) with ?code= or ?error=.
	The code is swapped once for a session, then the user continues. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { LoaderCircle, TriangleAlert } from 'lucide-svelte';
	import { exchangeCode } from '#lib/api/auth.ts';
	import { ApiError } from '#lib/api/client.ts';
	import { session } from '#lib/state/session.svelte.ts';

	const MESSAGES: Record<string, string> = {
		access_denied: 'Google sign-in was cancelled.',
		login_expired: 'Sign-in took too long. Please try again.',
		state_mismatch: 'Please start the sign-in again from this browser.',
		account_blocked: 'This account has been blocked. Please contact support.',
		account_conflict:
			'This email is already linked to another Need account. Please sign in with your mobile number.',
		email_not_verified: 'Your Google account email is not verified.',
		invalid_code: 'This sign-in link has expired. Please try again.',
		validation_error: 'This sign-in link is not valid. Please try again.'
	};
	const FALLBACK = 'Google sign-in failed. Please try again.';

	let errorText = $state<string | null>(null);

	onMount(async () => {
		const code = page.url.searchParams.get('code');
		const error = page.url.searchParams.get('error');

		if (!code) {
			errorText = MESSAGES[error ?? ''] ?? FALLBACK;
			return;
		}
		try {
			const result = await exchangeCode(code);
			session.signIn(result);
			// replaceState: the used code does not stay in the browser history
			await goto(result.needsOnboarding ? '/?onboarding=1' : '/dashboard', { replaceState: true });
		} catch (e) {
			errorText = e instanceof ApiError ? (MESSAGES[e.code] ?? e.message) : FALLBACK;
		}
	});
</script>

<svelte:head>
	<title>Signing in · Need</title>
</svelte:head>

<div class="min-h-screen flex items-center justify-center bg-neutral-950 text-white p-6">
	<div
		class="w-full max-w-sm p-8 rounded-[2rem] bg-white/10 border border-white/15 backdrop-blur-2xl text-center space-y-5"
	>
		{#if errorText}
			<div class="mx-auto w-12 h-12 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center">
				<TriangleAlert size={22} />
			</div>
			<div>
				<h1 class="text-xl font-extrabold tracking-tight">Couldn't sign you in</h1>
				<p class="text-neutral-300 text-sm mt-2">{errorText}</p>
			</div>
			<a
				href="/"
				class="block w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl hover:scale-[1.02] active:scale-95 transition-all"
			>
				Back to sign in
			</a>
		{:else}
			<LoaderCircle size={30} class="mx-auto animate-spin text-amber-400" />
			<p class="text-neutral-300 text-sm">Signing you in…</p>
		{/if}
	</div>
</div>

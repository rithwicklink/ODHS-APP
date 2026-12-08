<!-- src/routes/(app)/profile/+page.svelte
	Edit name, gender, mobile number and saved addresses. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import {
		Check, Home, Briefcase, Building, MapPin, Pencil, Plus, Smartphone, Star, Trash2, BadgeCheck, Mail
	} from 'lucide-svelte';
	import AddressForm from '#lib/components/AddressForm.svelte';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import {
		GENDERS, addressSummary, createAddress, deleteAddress, listAddresses, listLocalities, sendPhoneCode,
		updateAddress, updateMe, verifyPhone, type Address, type AddressInput, type Gender, type Locality
	} from '#lib/api/me.ts';
	import { session } from '#lib/state/session.svelte.ts';

	const card =
		'rounded-[2rem] p-6 sm:p-7 backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.04)]';
	const inputClass =
		'w-full px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 focus:border-amber-500 outline-none text-sm font-semibold transition-colors placeholder:text-neutral-400';

	// --- personal details -------------------------------------------------------
	let name = $state(session.user?.fullName ?? '');
	let gender = $state<Gender | ''>(session.user?.gender ?? '');
	let profileSaving = $state(false);
	let profileSaved = $state(false);
	let profileError = $state('');
	const profileChanged = $derived(
		name.trim() !== (session.user?.fullName ?? '') || (gender || null) !== (session.user?.gender ?? null)
	);

	async function saveProfile(event: SubmitEvent) {
		event.preventDefault();
		profileSaving = true;
		profileError = '';
		try {
			session.update(await updateMe({ fullName: name.trim(), gender: gender || null }));
			name = session.user?.fullName ?? name;
			profileSaved = true;
			setTimeout(() => (profileSaved = false), 2500);
		} catch (e) {
			profileError = errorMessage(e);
		} finally {
			profileSaving = false;
		}
	}

	// --- mobile number ------------------------------------------------------------
	let changingPhone = $state(false);
	let mobile = $state('');
	let code = $state('');
	let codeSent = $state(false);
	let phoneBusy = $state(false);
	let phoneError = $state('');
	let resendIn = $state(0);
	let resendTimer: ReturnType<typeof setInterval> | undefined;
	const mobileValid = $derived(/^[6-9]\d{9}$/.test(mobile));

	function startPhoneChange() {
		changingPhone = true;
		mobile = '';
		code = '';
		codeSent = false;
		phoneError = '';
	}

	async function sendCode() {
		phoneBusy = true;
		phoneError = '';
		try {
			const sent = await sendPhoneCode(mobile);
			codeSent = true;
			code = '';
			clearInterval(resendTimer);
			resendIn = sent.resendAfter;
			resendTimer = setInterval(() => {
				resendIn -= 1;
				if (resendIn <= 0) clearInterval(resendTimer);
			}, 1000);
		} catch (e) {
			phoneError = errorMessage(e);
		} finally {
			phoneBusy = false;
		}
	}

	async function confirmCode() {
		phoneBusy = true;
		phoneError = '';
		try {
			session.update(await verifyPhone(mobile, code));
			changingPhone = false;
		} catch (e) {
			const left = e instanceof ApiError ? e.details.attemptsLeft : undefined;
			phoneError = typeof left === 'number' ? `${errorMessage(e)}. ${left} attempts left.` : errorMessage(e);
			code = '';
		} finally {
			phoneBusy = false;
		}
	}

	// --- addresses ------------------------------------------------------------------
	let addresses = $state<Address[]>([]);
	let localities = $state<Locality[]>([]);
	let addressesLoading = $state(true);
	let addressesError = $state('');
	/** 'new', an address id being edited, or null. */
	let editing = $state<string | null>(null);

	async function loadAddresses() {
		try {
			[addresses, localities] = await Promise.all([listAddresses(), listLocalities()]);
		} catch (e) {
			addressesError = errorMessage(e);
		} finally {
			addressesLoading = false;
		}
	}

	async function saveNew(input: AddressInput) {
		await createAddress(input);
		addresses = await listAddresses();
		editing = null;
	}

	async function saveEdit(id: string, input: AddressInput) {
		await updateAddress(id, input);
		addresses = await listAddresses();
		editing = null;
	}

	async function makeDefault(id: string) {
		addressesError = '';
		try {
			await updateAddress(id, { isDefault: true });
			addresses = await listAddresses();
		} catch (e) {
			addressesError = errorMessage(e);
		}
	}

	async function remove(address: Address) {
		if (!confirm(`Delete this address?\n${addressSummary(address)}`)) return;
		addressesError = '';
		try {
			await deleteAddress(address.id);
			addresses = await listAddresses();
		} catch (e) {
			addressesError = errorMessage(e);
		}
	}

	const typeIcon = (type: Address['locationType']) => (type === 'home' ? Home : type === 'office' ? Briefcase : Building);
	const typeLabel = (type: Address['locationType']) => type[0].toUpperCase() + type.slice(1);
	const initials = $derived(
		(session.user?.fullName ?? '?')
			.split(/\s+/)
			.map((part) => part[0])
			.slice(0, 2)
			.join('')
			.toUpperCase()
	);

	onMount(() => {
		loadAddresses();
		return () => clearInterval(resendTimer);
	});
</script>

<svelte:head>
	<title>My Profile · Need</title>
</svelte:head>

<div class="w-full space-y-8">
	<section class="flex items-center gap-5">
		{#if session.user?.avatarUrl}
			<img src={session.user.avatarUrl} alt="" referrerpolicy="no-referrer" class="w-16 h-16 rounded-2xl object-cover shadow-md" />
		{:else}
			<div class="w-16 h-16 rounded-2xl bg-black dark:bg-white text-white dark:text-black flex items-center justify-center text-xl font-black shadow-md">
				{initials}
			</div>
		{/if}
		<div>
			<h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight">My Profile</h1>
			<p class="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 mt-1.5">
				Your details and the addresses professionals visit.
			</p>
		</div>
	</section>

	<div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
		<div class="space-y-6">
			<!-- Personal details -->
			<form onsubmit={saveProfile} class="{card} space-y-4">
				<h2 class="text-lg font-extrabold">Personal details</h2>

				{#if session.user?.email}
					<div class="flex items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
						<Mail size={15} /> {session.user.email}
					</div>
				{/if}

				<label class="block space-y-1.5">
					<span class="text-[11px] font-bold uppercase tracking-wider text-neutral-500">Full name</span>
					<input bind:value={name} maxlength="100" placeholder="Your full name" class={inputClass} />
				</label>

				<div class="space-y-1.5">
					<span class="text-[11px] font-bold uppercase tracking-wider text-neutral-500">Gender</span>
					<div class="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Gender">
						{#each GENDERS as g}
							<button
								type="button"
								role="radio"
								aria-checked={gender === g.value}
								onclick={() => (gender = g.value)}
								class="py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer {gender === g.value
									? 'bg-amber-400 text-black'
									: 'bg-black/[0.04] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300'}"
							>
								{g.label}
							</button>
						{/each}
					</div>
				</div>

				{#if profileError}
					<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{profileError}</p>
				{/if}

				<button
					type="submit"
					disabled={!profileChanged || name.trim().length < 2 || profileSaving}
					class="px-6 py-3 rounded-2xl bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold disabled:opacity-40 inline-flex items-center gap-2 cursor-pointer"
				>
					{#if profileSaved}
						<Check size={15} /> Saved
					{:else}
						{profileSaving ? 'Saving…' : 'Save details'}
					{/if}
				</button>
			</form>

			<!-- Mobile number -->
			<section class="{card} space-y-4">
				<h2 class="text-lg font-extrabold">Mobile number</h2>

				{#if !changingPhone}
					<div class="flex items-center justify-between gap-4">
						<div class="flex items-center gap-3">
							<div class="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
								<Smartphone size={18} />
							</div>
							{#if session.user?.phone}
								<div>
									<p class="font-bold">+91 {session.user.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</p>
									<p class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
										<BadgeCheck size={13} /> Verified
									</p>
								</div>
							{:else}
								<p class="text-sm text-neutral-500">No mobile number yet</p>
							{/if}
						</div>
						<button
							onclick={startPhoneChange}
							class="px-4 py-2 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-xs font-bold cursor-pointer"
						>
							{session.user?.phone ? 'Change' : 'Add'}
						</button>
					</div>
				{:else}
					<div in:fade={{ duration: 150 }} class="space-y-3">
						<input
							type="tel"
							inputmode="numeric"
							aria-label="New mobile number"
							placeholder="New 10-digit mobile number"
							maxlength="10"
							value={mobile}
							oninput={(e) => {
								mobile = e.currentTarget.value.replace(/\D/g, '').slice(0, 10);
								e.currentTarget.value = mobile;
								codeSent = false;
							}}
							class={inputClass}
						/>
						{#if codeSent}
							<input
								inputmode="numeric"
								autocomplete="one-time-code"
								aria-label="Verification code"
								placeholder="4-digit code sent to +91 {mobile}"
								maxlength="4"
								value={code}
								oninput={(e) => {
									code = e.currentTarget.value.replace(/\D/g, '').slice(0, 4);
									e.currentTarget.value = code;
								}}
								class="{inputClass} tracking-widest"
							/>
						{/if}
						{#if phoneError}
							<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{phoneError}</p>
						{/if}
						<div class="flex flex-wrap items-center gap-2">
							{#if codeSent}
								<button
									onclick={confirmCode}
									disabled={code.length !== 4 || phoneBusy}
									class="px-6 py-3 rounded-2xl bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer"
								>
									{phoneBusy ? 'Verifying…' : 'Verify & save'}
								</button>
								<button
									onclick={sendCode}
									disabled={resendIn > 0 || phoneBusy}
									class="px-4 py-3 text-xs font-bold text-amber-600 dark:text-amber-400 disabled:text-neutral-400 cursor-pointer"
								>
									{resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
								</button>
							{:else}
								<button
									onclick={sendCode}
									disabled={!mobileValid || phoneBusy}
									class="px-6 py-3 rounded-2xl bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer"
								>
									{phoneBusy ? 'Sending…' : 'Send code'}
								</button>
							{/if}
							<button
								onclick={() => (changingPhone = false)}
								class="px-4 py-3 rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-bold cursor-pointer"
							>
								Cancel
							</button>
						</div>
					</div>
				{/if}
			</section>
		</div>

		<!-- Saved addresses -->
		<section class="{card} space-y-4">
			<div class="flex items-center justify-between">
				<h2 class="text-lg font-extrabold">Saved addresses</h2>
				{#if editing !== 'new'}
					<button
						onclick={() => (editing = 'new')}
						class="px-4 py-2 rounded-full bg-amber-400 text-black text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
					>
						<Plus size={14} strokeWidth={3} /> Add address
					</button>
				{/if}
			</div>

			{#if addressesError}
				<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{addressesError}</p>
			{/if}

			{#if editing === 'new'}
				<div in:fade={{ duration: 150 }} class="p-4 rounded-3xl border border-amber-400/40 bg-amber-400/5">
					<AddressForm {localities} onsave={saveNew} oncancel={() => (editing = null)} />
				</div>
			{/if}

			{#if addressesLoading}
				<p class="text-sm text-neutral-500">Loading addresses…</p>
			{:else}
				<ul class="space-y-3">
					{#each addresses as address (address.id)}
						{@const Icon = typeIcon(address.locationType)}
						<li class="p-4 rounded-3xl border {address.isDefault ? 'border-amber-400/50' : 'border-black/10 dark:border-white/10'}">
							{#if editing === address.id}
								<AddressForm
									{localities}
									{address}
									onsave={(input) => saveEdit(address.id, input)}
									oncancel={() => (editing = null)}
								/>
							{:else}
								<div class="flex items-start gap-3">
									<div class="w-10 h-10 shrink-0 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] flex items-center justify-center">
										<Icon size={17} />
									</div>
									<div class="flex-1 min-w-0">
										<p class="font-bold flex items-center gap-2">
											{address.label ?? typeLabel(address.locationType)}
											{#if address.isDefault}
												<span class="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-extrabold uppercase">Default</span>
											{/if}
										</p>
										<p class="text-sm text-neutral-600 dark:text-neutral-300 break-words">{addressSummary(address)}</p>
										<p class="text-xs text-neutral-500 flex items-center gap-1 mt-0.5">
											<MapPin size={12} />
											{[address.landmark && `Near ${address.landmark}`, address.cityName, address.pincode].filter(Boolean).join(' · ')}
										</p>
									</div>
								</div>
								<div class="flex flex-wrap gap-2 mt-3 pl-13">
									<button onclick={() => (editing = address.id)} class="px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
										<Pencil size={12} /> Edit
									</button>
									{#if !address.isDefault}
										<button onclick={() => makeDefault(address.id)} class="px-3 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
											<Star size={12} /> Set as default
										</button>
									{/if}
									{#if addresses.length > 1}
										<button onclick={() => remove(address)} class="px-3 py-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
											<Trash2 size={12} /> Delete
										</button>
									{/if}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</div>

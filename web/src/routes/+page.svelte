<!-- src/routes/+page.svelte -->
<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { quintOut } from 'svelte/easing';
	import {
		ArrowRight, Download, Sparkles, ShieldCheck, Users,
		Smartphone, User, MapPin, Check, Home, Briefcase, Building
	} from 'lucide-svelte';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { googleSignInUrl, sendOtp, verifyOtp } from '#lib/api/auth.ts';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import { session } from '#lib/state/session.svelte.ts';
	import {
		GENDERS, LOCATION_TYPES, createAddress, listLocalities, sendPhoneCode, updateMe, verifyPhone,
		type Gender, type Locality, type LocationType
	} from '#lib/api/me.ts';

	// Background Slideshow Images
	const images = [
		'/assets/1.jpg',
		'/assets/2.jpg',
		'/assets/3.jpg',
		'/assets/4.jpg'
	];
	let currentImageIndex = $state(0);

	onMount(() => {
		const timer = setInterval(() => {
			currentImageIndex = (currentImageIndex + 1) % images.length;
		}, 5000);

		// Already signed in? Users who have not finished setup (name, mobile,
		// address) continue here; everyone else goes straight to the dashboard.
		const onboarding = page.url.searchParams.has('onboarding');
		session.restore().then((signedIn) => {
			if (!signedIn) return;
			if (onboarding || session.needsOnboarding) {
				startOnboarding();
			} else {
				goto('/dashboard', { replaceState: true });
			}
		});

		return () => {
			clearInterval(timer);
			clearInterval(resendTimer);
		};
	});

	// Inline Auth & Onboarding State Machine
	let step = $state<'auth' | 'otp' | 'profile' | 'phone' | 'location'>('auth');

	// Form Fields
	let phoneNumber = $state('');
	let otp = $state(['', '', '', '']);
	let errorText = $state('');
	let googleLoading = $state(false);
	let resendIn = $state(0);
	let resendTimer: ReturnType<typeof setInterval> | undefined;

	const phoneValid = $derived(/^[6-9]\d{9}$/.test(phoneNumber));
	let isLoading = $state(false);

	// Setup (after sign-in): name & gender -> mobile number -> location
	let name = $state('');
	let gender = $state<Gender | ''>('');

	let mobile = $state('');
	let mobileCode = $state('');
	let mobileCodeSent = $state(false);
	const mobileValid = $derived(/^[6-9]\d{9}$/.test(mobile));

	let locationType = $state<LocationType>('home');
	let localities = $state<Locality[]>([]);
	let localityQuery = $state('');
	let localityId = $state<number | null>(null);
	let line1 = $state('');
	let line2 = $state('');
	let landmark = $state('');
	let pincode = $state('');
	const localityMatches = $derived(
		localities.filter((l) => l.name.toLowerCase().includes(localityQuery.trim().toLowerCase())).slice(0, 8)
	);
	const pincodeValid = $derived(pincode === '' || /^[1-9]\d{5}$/.test(pincode));

	const stepIndex = $derived(
		step === 'auth' || step === 'otp' ? 0 : step === 'profile' ? 1 : step === 'phone' ? 2 : 3
	);
	const stepTitle = $derived(
		{ auth: 'Customer Portal', otp: 'Verify OTP', profile: 'Your Profile', phone: 'Mobile Number', location: 'Service Location' }[step]
	);

	function handleGoogleSignIn() {
		googleLoading = true;
		// The API redirects to Google, then back to /auth/callback with a one-time code.
		window.location.href = googleSignInUrl(`${window.location.origin}/auth/callback`);
	}

	function startResendCountdown(seconds: number) {
		clearInterval(resendTimer);
		resendIn = seconds;
		resendTimer = setInterval(() => {
			resendIn -= 1;
			if (resendIn <= 0) clearInterval(resendTimer);
		}, 1000);
	}

	async function handleAuthSubmit() {
		errorText = '';
		isLoading = true;
		try {
			const sent = await sendOtp(phoneNumber);
			otp = ['', '', '', ''];
			step = 'otp';
			startResendCountdown(sent.resendAfter);
			setTimeout(() => document.getElementById('otp-0')?.focus(), 50);
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			isLoading = false;
		}
	}

	async function handleResend() {
		errorText = '';
		try {
			const sent = await sendOtp(phoneNumber);
			otp = ['', '', '', ''];
			startResendCountdown(sent.resendAfter);
			document.getElementById('otp-0')?.focus();
		} catch (e) {
			errorText = errorMessage(e);
		}
	}

	async function handleVerifyOTP() {
		errorText = '';
		isLoading = true;
		try {
			const result = await verifyOtp(phoneNumber, otp.join(''));
			session.signIn(result);
			if (result.needsOnboarding) {
				startOnboarding();
			} else {
				await goto('/dashboard');
			}
		} catch (e) {
			const left = e instanceof ApiError ? e.details.attemptsLeft : undefined;
			errorText =
				typeof left === 'number'
					? `${errorMessage(e)}. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`
					: errorMessage(e);
			otp = ['', '', '', ''];
			document.getElementById('otp-0')?.focus();
		} finally {
			isLoading = false;
		}
	}

	function changePhoneNumber() {
		errorText = '';
		step = 'auth';
	}

	// --- setup after sign-in --------------------------------------------------

	/** Show the first setup step that still needs doing. */
	function startOnboarding() {
		const user = session.user;
		name = user?.fullName ?? '';
		gender = user?.gender ?? '';
		errorText = '';
		if (!user?.fullName || !user.gender) step = 'profile';
		else nextAfterProfile();
	}

	function nextAfterProfile() {
		if (session.needsPhone) {
			step = 'phone';
		} else if (session.needsOnboarding) {
			openLocationStep();
		} else {
			goto('/dashboard');
		}
	}

	async function openLocationStep() {
		step = 'location';
		errorText = '';
		if (localities.length === 0) {
			try {
				localities = await listLocalities();
			} catch (e) {
				errorText = errorMessage(e);
			}
		}
	}

	async function handleProfileSubmit() {
		errorText = '';
		isLoading = true;
		try {
			session.update(await updateMe({ fullName: name.trim(), gender: gender || null }));
			nextAfterProfile();
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			isLoading = false;
		}
	}

	async function handleSendMobileCode() {
		errorText = '';
		isLoading = true;
		try {
			const sent = await sendPhoneCode(mobile);
			mobileCode = '';
			mobileCodeSent = true;
			startResendCountdown(sent.resendAfter);
			setTimeout(() => document.getElementById('mobile-code')?.focus(), 50);
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			isLoading = false;
		}
	}

	async function handleVerifyMobile() {
		errorText = '';
		isLoading = true;
		try {
			session.update(await verifyPhone(mobile, mobileCode));
			nextAfterProfile();
		} catch (e) {
			const left = e instanceof ApiError ? e.details.attemptsLeft : undefined;
			errorText =
				typeof left === 'number'
					? `${errorMessage(e)}. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`
					: errorMessage(e);
			mobileCode = '';
		} finally {
			isLoading = false;
		}
	}

	function handleMobileInput(e: Event) {
		const target = e.target as HTMLInputElement;
		mobile = target.value.replace(/\D/g, '').slice(0, 10);
		target.value = mobile;
		mobileCodeSent = false;
	}

	function handleMobileCodeInput(e: Event) {
		const target = e.target as HTMLInputElement;
		mobileCode = target.value.replace(/\D/g, '').slice(0, 4);
		target.value = mobileCode;
		if (mobileCode.length === 4 && !isLoading) handleVerifyMobile();
	}

	function chooseLocality(locality: Locality) {
		localityId = locality.id;
		localityQuery = locality.name;
		if (!pincode && locality.pincode) pincode = locality.pincode;
	}

	async function handleFinishOnboarding() {
		if (localityId === null) return;
		errorText = '';
		isLoading = true;
		try {
			await createAddress({
				locationType,
				line1: line1.trim(),
				line2: line2.trim() || null,
				landmark: landmark.trim() || null,
				localityId,
				pincode: pincode || null
			});
			await session.reload();
			await goto('/dashboard');
		} catch (e) {
			errorText = errorMessage(e);
			isLoading = false;
		}
	}

	async function handleSignOut() {
		await session.logout();
		step = 'auth';
		errorText = '';
	}

	function handlePhoneInput(e: Event) {
		const target = e.target as HTMLInputElement;
		phoneNumber = target.value.replace(/\D/g, '').slice(0, 10);
		target.value = phoneNumber;
	}

	function handleOtpInput(e: Event, index: number) {
		const target = e.target as HTMLInputElement;
		const digits = target.value.replace(/\D/g, '');
		if (digits.length > 1) {
			// pasted or autofilled the whole code
			otp = digits.slice(0, 4).padEnd(4, ' ').split('').map((d) => d.trim());
			document.getElementById(`otp-${Math.min(digits.length, 4) - 1}`)?.focus();
		} else {
			otp[index] = digits;
			target.value = digits;
			if (digits && index < 3) document.getElementById(`otp-${index + 1}`)?.focus();
		}
		if (otp.join('').length === 4 && !isLoading) handleVerifyOTP();
	}

	function handleOtpKeydown(e: KeyboardEvent, index: number) {
		if (e.key === 'Backspace' && !otp[index] && index > 0) {
			document.getElementById(`otp-${index - 1}`)?.focus();
		}
	}
</script>

<div class="min-h-screen relative flex flex-col justify-between overflow-hidden text-white p-6 sm:p-10 lg:px-16 xl:px-24">
	
	<!-- Blurred Background Slideshow -->
	<div class="absolute inset-0 z-0 overflow-hidden bg-neutral-950">
		{#each images as img, i}
			{#if i === currentImageIndex}
				<div 
					in:fade={{ duration: 1000 }} 
					out:fade={{ duration: 1000 }}
					class="absolute inset-0 bg-cover bg-center filter blur-[14px] scale-105 transition-transform duration-1000"
					style="background-image: url('{img}');">
				</div>
			{/if}
		{/each}
		<div class="absolute inset-0 bg-black/65 backdrop-blur-[3px]"></div>
	</div>

	<!-- Top Brand Header (Sign In button removed) -->
	<header in:fly={{ y: -20, duration: 800, easing: quintOut }} class="relative z-10 w-full flex justify-between items-center">
		<div class="flex items-center gap-3">
			<div class="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 text-white flex items-center justify-center font-extrabold text-lg shadow-xl">
				K
			</div>
			<span class="text-white font-extrabold text-xl tracking-tight">Need<span class="text-amber-500">.</span></span>
		</div>

		<div class="hidden sm:flex items-center gap-2 px-4 py-1.5 rounded-full backdrop-blur-xl bg-white/5 border border-white/15 text-neutral-300 text-xs font-semibold">
			<MapPin size={13} class="text-amber-400" /> Kozhikode, Kerala
		</div>
	</header>

	<!-- Main Split Content Area -->
	<main class="relative z-10 w-full my-auto py-8">
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-16 items-center">
			
			<!-- LEFT SIDE (5 Cols): Interactive Login / Onboarding Glass Box -->
			<div in:fly={{ x: -30, duration: 800, easing: quintOut, delay: 100 }} class="lg:col-span-5 w-full max-w-md mx-auto lg:mx-0">
				<div class="p-7 sm:p-9 rounded-[2.2rem] backdrop-blur-3xl bg-white/10 border border-white/20 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.6)]">
					
					<!-- Step Progress Pills -->
					<div class="flex items-center justify-between mb-7">
						<span class="text-xs font-extrabold uppercase tracking-wider text-amber-400">
							{stepTitle}
						</span>
						<div class="flex gap-1.5">
							{#each Array(4) as _, i}
								<div class="h-1.5 rounded-full transition-all duration-500 {i === stepIndex ? 'w-7 bg-amber-400' : i < stepIndex ? 'w-2 bg-white/60' : 'w-2 bg-white/20'}"></div>
							{/each}
						</div>
					</div>

					<!-- STEP 1: GOOGLE OR MOBILE NUMBER -->
					{#if step === 'auth'}
						<div in:fade={{ duration: 250 }} class="space-y-5">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Book a Service</h2>
								<p class="text-neutral-300 text-xs mt-1">Sign in with Google or your mobile number to continue</p>
							</div>

							<!-- Primary: Google -->
							<button
								onclick={handleGoogleSignIn}
								disabled={googleLoading}
								class="w-full py-3.5 bg-white text-neutral-900 font-bold text-sm rounded-2xl flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 disabled:opacity-60 transition-all shadow-lg"
							>
								<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
									<path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
									<path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
									<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
									<path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/>
								</svg>
								{googleLoading ? 'Opening Google…' : 'Continue with Google'}
							</button>

							<div class="flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
								<div class="h-px flex-1 bg-white/15"></div>
								or use your mobile number
								<div class="h-px flex-1 bg-white/15"></div>
							</div>

							<!-- Secondary: mobile number + OTP -->
							<div class="relative">
								<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
									<Smartphone size={17} />
									<span class="ml-2 text-sm font-bold border-r border-white/20 pr-2.5">+91</span>
								</div>
								<input
									type="tel"
									inputmode="numeric"
									autocomplete="tel-national"
									aria-label="Mobile number"
									value={phoneNumber}
									oninput={handlePhoneInput}
									onkeydown={(e) => e.key === 'Enter' && phoneValid && !isLoading && handleAuthSubmit()}
									placeholder="98765 43210"
									maxlength="10"
									class="w-full pl-24 pr-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-base font-semibold focus:outline-none transition-all"
								/>
							</div>

							{#if errorText}
								<p role="alert" class="text-xs font-semibold text-red-300 bg-red-500/10 border border-red-400/20 rounded-xl px-3 py-2">{errorText}</p>
							{/if}

							<button
								onclick={handleAuthSubmit}
								disabled={!phoneValid || isLoading}
								class="w-full py-3.5 bg-gradient-to-r from-amber-400 to-orange-500 text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all shadow-lg"
							>
								{isLoading ? 'Sending OTP...' : 'Send OTP'} <ArrowRight size={17} strokeWidth={2.5} />
							</button>
						</div>

					<!-- STEP 2: OTP -->
					{:else if step === 'otp'}
						<div in:fade={{ duration: 250 }} class="space-y-5">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Enter OTP</h2>
								<p class="text-neutral-300 text-xs mt-1">4-digit code sent to +91 {phoneNumber}</p>
							</div>

							<div class="flex justify-between gap-2.5">
								{#each otp as digit, i}
									<input
										id={`otp-${i}`}
										type="text"
										inputmode="numeric"
										autocomplete={i === 0 ? 'one-time-code' : 'off'}
										aria-label={`Digit ${i + 1}`}
										maxlength={i === 0 ? 4 : 1}
										value={digit}
										oninput={(e) => handleOtpInput(e, i)}
										onkeydown={(e) => handleOtpKeydown(e, i)}
										class="w-14 h-14 text-center text-xl font-black bg-black/30 border border-white/20 focus:border-amber-400 rounded-2xl text-white outline-none transition-all"
									/>
								{/each}
							</div>

							{#if errorText}
								<p role="alert" class="text-xs font-semibold text-red-300 bg-red-500/10 border border-red-400/20 rounded-xl px-3 py-2">{errorText}</p>
							{/if}

							<button
								onclick={handleVerifyOTP}
								disabled={otp.join('').length !== 4 || isLoading}
								class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
							>
								{isLoading ? 'Verifying...' : 'Verify OTP'} <ArrowRight size={17} />
							</button>

							<div class="flex items-center justify-between text-xs">
								<button onclick={changePhoneNumber} class="text-neutral-300 hover:text-white">
									← Change phone number
								</button>
								<button onclick={handleResend} disabled={resendIn > 0} class="font-bold text-amber-400 hover:text-amber-300 disabled:text-neutral-500 disabled:font-semibold">
									{resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
								</button>
							</div>
						</div>

					<!-- STEP 3: NAME & GENDER -->
					{:else if step === 'profile'}
						<div in:fade={{ duration: 250 }} class="space-y-5">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">About You</h2>
								<p class="text-neutral-300 text-xs mt-1">Help our service professionals identify you</p>
							</div>

							<div class="relative">
								<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
									<User size={17} />
								</div>
								<input 
									type="text" 
									bind:value={name} 
									placeholder="Your Full Name" 
									class="w-full pl-11 pr-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all" 
								/>
							</div>

							<div>
								<span class="text-[11px] font-bold text-neutral-300 uppercase tracking-wider block mb-2">Select Gender</span>
								<div class="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Gender">
									{#each GENDERS as g}
										<button
											role="radio"
											aria-checked={gender === g.value}
											onclick={() => gender = g.value}
											class="py-2.5 rounded-xl text-xs font-bold transition-all {gender === g.value ? 'bg-amber-400 text-black shadow-md' : 'bg-black/30 border border-white/10 text-neutral-300 hover:bg-white/10'}"
										>
											{g.label}
										</button>
									{/each}
								</div>
							</div>

							{#if errorText}
								<p role="alert" class="text-xs font-semibold text-red-300 bg-red-500/10 border border-red-400/20 rounded-xl px-3 py-2">{errorText}</p>
							{/if}

							<button
								onclick={handleProfileSubmit}
								disabled={name.trim().length < 2 || !gender || isLoading}
								class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
							>
								{isLoading ? 'Saving...' : 'Continue'} <ArrowRight size={17} />
							</button>
							<button onclick={handleSignOut} class="w-full text-center text-xs text-neutral-400 hover:text-white">
								Not you? Sign out
							</button>
						</div>

					<!-- STEP 4: MOBILE NUMBER (Google users) -->
					{:else if step === 'phone'}
						<div in:fade={{ duration: 250 }} class="space-y-5">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Your Mobile Number</h2>
								<p class="text-neutral-300 text-xs mt-1">Professionals call this number when they are on the way</p>
							</div>

							<div class="relative">
								<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
									<Smartphone size={17} />
									<span class="ml-2 text-sm font-bold border-r border-white/20 pr-2.5">+91</span>
								</div>
								<input
									type="tel"
									inputmode="numeric"
									autocomplete="tel-national"
									aria-label="Your mobile number"
									value={mobile}
									oninput={handleMobileInput}
									placeholder="98765 43210"
									maxlength="10"
									class="w-full pl-24 pr-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-base font-semibold focus:outline-none transition-all"
								/>
							</div>

							{#if mobileCodeSent}
								<div in:fade={{ duration: 150 }} class="space-y-2">
									<input
										id="mobile-code"
										type="text"
										inputmode="numeric"
										autocomplete="one-time-code"
										aria-label="Verification code"
										value={mobileCode}
										oninput={handleMobileCodeInput}
										placeholder="4-digit code"
										maxlength="4"
										class="w-full px-4 py-3.5 text-center tracking-[0.6em] bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 placeholder:tracking-normal text-lg font-black outline-none transition-all"
									/>
									<div class="flex justify-between text-xs">
										<span class="text-neutral-400">Code sent to +91 {mobile}</span>
										<button onclick={handleSendMobileCode} disabled={resendIn > 0 || isLoading} class="font-bold text-amber-400 hover:text-amber-300 disabled:text-neutral-500 disabled:font-semibold">
											{resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
										</button>
									</div>
								</div>
							{/if}

							{#if errorText}
								<p role="alert" class="text-xs font-semibold text-red-300 bg-red-500/10 border border-red-400/20 rounded-xl px-3 py-2">{errorText}</p>
							{/if}

							{#if mobileCodeSent}
								<button
									onclick={handleVerifyMobile}
									disabled={mobileCode.length !== 4 || isLoading}
									class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
								>
									{isLoading ? 'Verifying...' : 'Verify & Continue'} <ArrowRight size={17} />
								</button>
							{:else}
								<button
									onclick={handleSendMobileCode}
									disabled={!mobileValid || isLoading}
									class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
								>
									{isLoading ? 'Sending...' : 'Send Code'} <ArrowRight size={17} />
								</button>
							{/if}
							<button onclick={() => (step = 'profile')} class="w-full text-center text-xs text-neutral-300 hover:text-white">
								← Back
							</button>
						</div>

					<!-- STEP 5: LOCATION -->
					{:else if step === 'location'}
						<div in:fade={{ duration: 250 }} class="space-y-4">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Default Location</h2>
								<p class="text-neutral-300 text-xs mt-1">Where do you need services in Kozhikode?</p>
							</div>

							<!-- Home / Office / Other -->
							<div class="flex gap-2" role="radiogroup" aria-label="Address type">
								{#each LOCATION_TYPES as t}
									{@const Icon = t.value === 'home' ? Home : t.value === 'office' ? Briefcase : Building}
									<button
										role="radio"
										aria-checked={locationType === t.value}
										onclick={() => (locationType = t.value)}
										class="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all {locationType === t.value ? 'bg-amber-400 text-black' : 'bg-black/30 border border-white/10 text-neutral-300'}"
									>
										<Icon size={14} /> {t.label}
									</button>
								{/each}
							</div>

							<!-- Locality (from the API) -->
							<div class="space-y-2">
								<div class="relative">
									<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
										<MapPin size={17} />
									</div>
									<input
										type="text"
										aria-label="Locality"
										value={localityQuery}
										oninput={(e) => { localityQuery = e.currentTarget.value; localityId = null; }}
										placeholder="Search Kozhikode locality..."
										class="w-full pl-11 pr-4 py-3 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all"
									/>
								</div>
								<div class="flex flex-wrap gap-1.5">
									{#each localityMatches as loc}
										<button
											onclick={() => chooseLocality(loc)}
											class="px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors {localityId === loc.id ? 'bg-amber-400 text-black' : 'bg-white/10 hover:bg-white/20 text-neutral-200'}"
										>
											{loc.name}
										</button>
									{:else}
										{#if localities.length > 0}
											<span class="text-[11px] text-neutral-400">We don't serve this area yet. Pick the nearest locality.</span>
										{/if}
									{/each}
								</div>
							</div>

							<!-- Address details -->
							<input
								type="text"
								aria-label="House / flat / building"
								bind:value={line1}
								placeholder="House / flat / building *"
								maxlength="200"
								class="w-full px-4 py-3 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all"
							/>
							<input
								type="text"
								aria-label="Street / area"
								bind:value={line2}
								placeholder="Street / area (optional)"
								maxlength="200"
								class="w-full px-4 py-3 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all"
							/>
							<div class="grid grid-cols-5 gap-2">
								<input
									type="text"
									aria-label="Landmark"
									bind:value={landmark}
									placeholder="Landmark (optional)"
									maxlength="200"
									class="col-span-3 w-full px-4 py-3 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all"
								/>
								<input
									type="text"
									inputmode="numeric"
									aria-label="Pincode"
									value={pincode}
									oninput={(e) => { pincode = e.currentTarget.value.replace(/\D/g, '').slice(0, 6); e.currentTarget.value = pincode; }}
									placeholder="Pincode"
									maxlength="6"
									class="col-span-2 w-full px-4 py-3 bg-black/30 border focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all {pincodeValid ? 'border-white/15' : 'border-red-400/60'}"
								/>
							</div>

							{#if errorText}
								<p role="alert" class="text-xs font-semibold text-red-300 bg-red-500/10 border border-red-400/20 rounded-xl px-3 py-2">{errorText}</p>
							{/if}

							<button
								onclick={handleFinishOnboarding}
								disabled={localityId === null || !line1.trim() || !pincodeValid || isLoading}
								class="w-full py-3.5 bg-gradient-to-r from-amber-400 to-orange-500 text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all shadow-lg"
							>
								{isLoading ? 'Entering Homepage...' : 'Save & Enter Homepage'} <Check size={17} strokeWidth={2.5} />
							</button>
						</div>
					{/if}

				</div>
			</div>

			<!-- RIGHT SIDE (7 Cols): Welcome Pitch, Cards & Partner APK Button -->
			<div in:fly={{ x: 30, duration: 800, easing: quintOut, delay: 200 }} class="lg:col-span-7 space-y-8 text-left">
				
				<div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full backdrop-blur-xl bg-white/10 border border-white/20 text-white text-xs font-bold uppercase tracking-wider shadow-lg">
					<Sparkles size={14} class="text-amber-400" /> On-Demand Home Services in Kozhikode
				</div>

				<h1 class="text-4xl sm:text-5xl xl:text-6xl font-extrabold text-white tracking-tight leading-[1.1]">
					Trusted experts for your <span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-orange-500">household needs.</span>
				</h1>

				<p class="text-neutral-300 text-base sm:text-lg max-w-2xl font-medium leading-relaxed">
					Whether you need a verified electrician, an expert plumber, or a professional cleaning crew for your home or office—or if you are a skilled provider looking to grow your business in Kozhikode, we connect you instantly.
				</p>

				<!-- Dual Audience Feature Cards -->
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div class="p-6 rounded-3xl backdrop-blur-2xl bg-white/10 border border-white/20 text-white shadow-xl">
						<div class="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
							<ShieldCheck size={20} />
						</div>
						<h3 class="font-bold text-lg mb-1">For Customers</h3>
						<p class="text-neutral-300 text-xs leading-relaxed">
							Sign in using the quick box on the left for instant inspections, transparent pricing, and trusted local professionals.
						</p>
					</div>

					<div class="p-6 rounded-3xl backdrop-blur-2xl bg-white/10 border border-white/20 text-white shadow-xl">
						<div class="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-4">
							<Users size={20} />
						</div>
						<h3 class="font-bold text-lg mb-1">For Service Partners</h3>
						<p class="text-neutral-300 text-xs leading-relaxed">
							Cleaning agencies, electricians, and plumbers can register, receive live job pings, and track earnings via our Partner APK.
						</p>
					</div>
				</div>

				<!-- Partner APK Action Bar -->
				<div class="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
					<a href="/provider-download" class="w-full sm:w-auto px-8 py-4 backdrop-blur-2xl bg-white/15 border border-white/30 text-white font-extrabold rounded-2xl flex items-center justify-center gap-3 hover:bg-white/25 hover:scale-105 active:scale-95 transition-all shadow-2xl">
						<Download size={18} strokeWidth={2.5} /> Download Partner APK (For Agencies & Pros)
					</a>
				</div>

			</div>

		</div>
	</main>

	<!-- Footer Info -->
	<footer in:fade={{ duration: 1000, delay: 400 }} class="relative z-10 w-full text-center text-neutral-400 text-xs font-medium pt-4 border-t border-white/10">
		<p>© 2026 Need Platform. Built for Kozhikode, Kerala.</p>
	</footer>

</div>
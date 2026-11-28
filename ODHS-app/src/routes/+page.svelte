<!-- src/routes/+page.svelte -->
<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { quintOut } from 'svelte/easing';
	import { 
		ArrowRight, Download, Sparkles, ShieldCheck, Users, 
		Smartphone, Mail, User, MapPin, Navigation, Check, Home, Briefcase, Building 
	} from 'lucide-svelte';
	import { onMount } from 'svelte';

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
		return () => clearInterval(timer);
	});

	// Inline Auth & Onboarding State Machine
	let authMethod = $state<'phone' | 'email'>('phone');
	let step = $state<'auth' | 'otp' | 'profile' | 'location'>('auth');

	// Form Fields
	let phoneNumber = $state('');
	let email = $state('');
	let password = $state('');
	let otp = $state(['', '', '', '']);
	let name = $state('');
	let gender = $state('');
	let locationType = $state<'Home' | 'Office' | 'Other'>('Home');
	let locationQuery = $state('');
	let isLoading = $state(false);

	const savedLocations = ['Mavoor Road', 'Nadakkavu', 'Thondayad Bypass', 'Eranhipaalam'];

	const stepIndex = $derived(
		step === 'auth' ? 0 : 
		step === 'otp' ? 1 : 
		step === 'profile' ? 2 : 3
	);

	function handleAuthSubmit() {
		isLoading = true;
		setTimeout(() => {
			isLoading = false;
			if (authMethod === 'phone') {
				step = 'otp';
			} else {
				step = 'profile';
			}
		}, 600);
	}

	function handleVerifyOTP() {
		isLoading = true;
		setTimeout(() => {
			isLoading = false;
			step = 'profile';
		}, 600);
	}

	function handleProfileSubmit() {
		step = 'location';
	}

	function handleFinishOnboarding() {
		isLoading = true;
		setTimeout(() => {
			window.location.href = '/dashboard';
		}, 700);
	}

	function handleOtpInput(e: Event, index: number) {
		const target = e.target as HTMLInputElement;
		if (target.value && index < 3) {
			document.getElementById(`otp-${index + 1}`)?.focus();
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
			<span class="text-white font-extrabold text-xl tracking-tight">KozhiCare<span class="text-amber-500">.</span></span>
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
							{step === 'auth' ? 'Customer Portal' : step === 'otp' ? 'Verify OTP' : step === 'profile' ? 'Your Profile' : 'Service Location'}
						</span>
						<div class="flex gap-1.5">
							{#each Array(4) as _, i}
								<div class="h-1.5 rounded-full transition-all duration-500 {i === stepIndex ? 'w-7 bg-amber-400' : i < stepIndex ? 'w-2 bg-white/60' : 'w-2 bg-white/20'}"></div>
							{/each}
						</div>
					</div>

					<!-- STEP 1: PHONE OR EMAIL -->
					{#if step === 'auth'}
						<div in:fade={{ duration: 250 }} class="space-y-5">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Book a Service</h2>
								<p class="text-neutral-300 text-xs mt-1">Sign in with your mobile number or email to continue</p>
							</div>

							<!-- Phone / Email Pill Switcher -->
							<div class="flex p-1 bg-black/30 border border-white/10 rounded-2xl">
								<button onclick={() => authMethod = 'phone'} class="flex-1 py-2 text-xs font-bold rounded-xl transition-all {authMethod === 'phone' ? 'bg-white text-black shadow-sm' : 'text-neutral-300 hover:text-white'}">
									Mobile OTP
								</button>
								<button onclick={() => authMethod = 'email'} class="flex-1 py-2 text-xs font-bold rounded-xl transition-all {authMethod === 'email' ? 'bg-white text-black shadow-sm' : 'text-neutral-300 hover:text-white'}">
									Email
								</button>
							</div>

							{#if authMethod === 'phone'}
								<div in:fade={{ duration: 150 }} class="relative">
									<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
										<Smartphone size={17} />
										<span class="ml-2 text-sm font-bold border-r border-white/20 pr-2.5">+91</span>
									</div>
									<input 
										type="tel" 
										bind:value={phoneNumber} 
										placeholder="98765 43210" 
										maxlength="10"
										class="w-full pl-24 pr-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-base font-semibold focus:outline-none transition-all" 
									/>
								</div>
							{:else}
								<div in:fade={{ duration: 150 }} class="space-y-3">
									<div class="relative">
										<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
											<Mail size={17} />
										</div>
										<input 
											type="email" 
											bind:value={email} 
											placeholder="you@example.com" 
											class="w-full pl-11 pr-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold focus:outline-none transition-all" 
										/>
									</div>
									<input 
										type="password" 
										bind:value={password} 
										placeholder="Password" 
										class="w-full px-4 py-3.5 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold focus:outline-none transition-all" 
									/>
								</div>
							{/if}

							<button 
								onclick={handleAuthSubmit}
								disabled={(authMethod === 'phone' && phoneNumber.length < 10) || (authMethod === 'email' && (!email || !password)) || isLoading}
								class="w-full py-3.5 bg-gradient-to-r from-amber-400 to-orange-500 text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all shadow-lg"
							>
								{isLoading ? 'Sending OTP...' : 'Continue'} <ArrowRight size={17} strokeWidth={2.5} />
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
								{#each otp as _, i}
									<input 
										id={`otp-${i}`} 
										type="text" 
										maxlength="1" 
										bind:value={otp[i]} 
										oninput={(e) => handleOtpInput(e, i)}
										class="w-14 h-14 text-center text-xl font-black bg-black/30 border border-white/20 focus:border-amber-400 rounded-2xl text-white outline-none transition-all" 
									/>
								{/each}
							</div>

							<button 
								onclick={handleVerifyOTP} 
								disabled={otp.join('').length !== 4 || isLoading}
								class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
							>
								{isLoading ? 'Verifying...' : 'Verify OTP'} <ArrowRight size={17} />
							</button>

							<button onclick={() => step = 'auth'} class="w-full text-center text-xs text-neutral-300 hover:text-white">
								← Change phone number
							</button>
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
								<div class="flex gap-2">
									{#each ['Male', 'Female', 'Other'] as g}
										<button 
											onclick={() => gender = g}
											class="flex-1 py-2.5 rounded-xl text-xs font-bold transition-all {gender === g ? 'bg-amber-400 text-black shadow-md' : 'bg-black/30 border border-white/10 text-neutral-300 hover:bg-white/10'}"
										>
											{g}
										</button>
									{/each}
								</div>
							</div>

							<button 
								onclick={handleProfileSubmit} 
								disabled={name.length < 2}
								class="w-full py-3.5 bg-white text-black font-extrabold text-sm rounded-2xl flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all"
							>
								Next: Select Location <ArrowRight size={17} />
							</button>
						</div>

					<!-- STEP 4: LOCATION (HOME / OFFICE) -->
					{:else if step === 'location'}
						<div in:fade={{ duration: 250 }} class="space-y-4">
							<div>
								<h2 class="text-2xl font-extrabold tracking-tight">Default Location</h2>
								<p class="text-neutral-300 text-xs mt-1">Where do you need services in Kozhikode?</p>
							</div>

							<!-- Home / Office Selector -->
							<div class="flex gap-2">
								<button onclick={() => locationType = 'Home'} class="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all {locationType === 'Home' ? 'bg-amber-400 text-black' : 'bg-black/30 border border-white/10 text-neutral-300'}">
									<Home size={14} /> Home
								</button>
								<button onclick={() => locationType = 'Office'} class="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all {locationType === 'Office' ? 'bg-amber-400 text-black' : 'bg-black/30 border border-white/10 text-neutral-300'}">
									<Briefcase size={14} /> Office
								</button>
								<button onclick={() => locationType = 'Other'} class="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all {locationType === 'Other' ? 'bg-amber-400 text-black' : 'bg-black/30 border border-white/10 text-neutral-300'}">
									<Building size={14} /> Other
								</button>
							</div>

							<button 
								onclick={() => locationQuery = 'Current GPS Location (Kozhikode)'}
								class="w-full py-3 bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-blue-500/30 transition-colors"
							>
								<Navigation size={15} /> Detect Current GPS Location
							</button>

							<div class="relative">
								<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-neutral-300">
									<MapPin size={17} />
								</div>
								<input 
									type="text" 
									bind:value={locationQuery} 
									placeholder="Search Kozhikode locality..." 
									class="w-full pl-11 pr-4 py-3 bg-black/30 border border-white/15 focus:border-amber-400 rounded-2xl text-white placeholder:text-neutral-400 text-sm font-semibold outline-none transition-all" 
								/>
							</div>

							<!-- Quick Locality Pills -->
							<div class="flex flex-wrap gap-1.5">
								{#each savedLocations as loc}
									<button 
										onclick={() => locationQuery = loc}
										class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-neutral-200 transition-colors"
									>
										{loc}
									</button>
								{/each}
							</div>

							<button 
								onclick={handleFinishOnboarding} 
								disabled={locationQuery.length < 3 || isLoading}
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
		<p>© 2026 KozhiCare Platform. Built for Kozhikode, Kerala.</p>
	</footer>

</div>
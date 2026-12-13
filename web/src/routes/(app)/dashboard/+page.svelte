<!-- src/routes/(app)/dashboard/+page.svelte -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { fade, fly, scale } from 'svelte/transition';
	import {
		Heart, Star, MapPin, CheckCircle2, ArrowRight, ShieldCheck, Building2, UserCheck,
		Flame, Clock, Award, LoaderCircle
	} from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { formatPrice, listCategories, listServices, type Category, type ServiceItem } from '#lib/api/catalogue.ts';
	import { categoryStyle } from '#lib/catalogue-style.ts';
	import { booking } from '#lib/state/booking.svelte.ts';

	// Short blurbs per category code; categories without one show a generic line.
	const CATEGORY_BLURBS: Record<string, string> = {
		cleaning: 'Deep house cleaning, sofa wash & mobile car detailing',
		plumbing: 'Pipe leaks, bathroom fittings, water tank & motor repair',
		electrical: 'Wiring, inverter setup, switchboard & fan installations',
		ac_repair: 'Split AC servicing, gas refilling & washing machine fixes'
	};
	const CATEGORY_TINTS: Record<string, string> = {
		cleaning: 'from-emerald-500/20 to-teal-500/10 text-emerald-500',
		plumbing: 'from-blue-500/20 to-cyan-500/10 text-blue-500',
		electrical: 'from-amber-500/20 to-orange-500/10 text-amber-500',
		ac_repair: 'from-purple-500/20 to-indigo-500/10 text-purple-500'
	};

	let categories = $state<Category[]>([]);
	let mostUsed = $state<ServiceItem[]>([]);
	let agencies = $state<ServiceItem[]>([]);
	let loadingMostUsed = $state(true);
	let errorText = $state('');

	let selectedCategory = $state('All');
	let showFavouritesOnly = $state(false);
	// Saved on this device only for now (service ids).
	let favouriteIds = $state<string[]>([]);
	// Every service seen on this page, so favourites stay listed when a filter hides them.
	let known = $state<Record<string, ServiceItem>>({});

	function remember(items: ServiceItem[]) {
		for (const item of items) known[item.id] = item;
	}

	onMount(async () => {
		try {
			const [cats, top] = await Promise.all([
				listCategories(),
				listServices({ providerType: 'agency', sort: 'rating', limit: 3 })
			]);
			categories = cats;
			agencies = top.items;
			remember(top.items);
		} catch (e) {
			errorText = errorMessage(e);
		}
	});

	// Most booked services, reloaded when the category filter changes.
	let requestNo = 0;
	$effect(() => {
		const category = selectedCategory === 'All' ? undefined : selectedCategory;
		const mine = ++requestNo;
		loadingMostUsed = true;
		listServices({ category, sort: 'popular', limit: 8 })
			.then((page) => {
				if (mine !== requestNo) return;
				mostUsed = page.items;
				remember(page.items);
			})
			.catch((e) => {
				if (mine === requestNo) errorText = errorMessage(e);
			})
			.finally(() => {
				if (mine === requestNo) loadingMostUsed = false;
			});
	});

	function toggleFavourite(id: string) {
		favouriteIds = favouriteIds.includes(id) ? favouriteIds.filter((f) => f !== id) : [...favouriteIds, id];
	}

	function handleInstantBook(service: ServiceItem) {
		booking.selectService(service);
		goto(`/slot-select?service=${service.id}`);
	}

	const filteredProviders = $derived(
		showFavouritesOnly ? mostUsed.filter((s) => favouriteIds.includes(s.id)) : mostUsed
	);

	const allFavourites = $derived(favouriteIds.map((id) => known[id]).filter((s): s is ServiceItem => !!s));
</script>

<div class="space-y-12 w-full">
	<!-- 1. HERO: WHAT WE ARE + KOZHIKODE METRICS -->
	<section class="relative rounded-[2.5rem] p-8 sm:p-12 overflow-hidden backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.07)]">
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
			<div class="lg:col-span-7 space-y-6">
				<div class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-extrabold uppercase tracking-wider">
					<MapPin size={14} /> Serving All Across Kozhikode
				</div>

				<h1 class="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-tight leading-[1.12]">
					Your home’s trusted partner for <span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600">everyday fixes & care.</span>
				</h1>

				<p class="text-neutral-600 dark:text-neutral-300 text-base sm:text-lg leading-relaxed font-medium max-w-3xl">
					<strong class="text-black dark:text-white">What We Are:</strong> Need is Kozhikode’s unified home services portal connecting households and offices directly with verified independent electricians, plumbers, AC technicians, and premier local cleaning agencies. Pick a service, choose a time slot, and book instantly with upfront pricing.
				</p>

				<div class="pt-2 flex flex-wrap gap-4">
					<a href="/services" class="px-8 py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center gap-2.5 hover:scale-[1.02] active:scale-95 transition-all shadow-lg">
						Explore All Services <ArrowRight size={18} />
					</a>
					<button
						onclick={() => (showFavouritesOnly = !showFavouritesOnly)}
						class="px-6 py-4 rounded-2xl border text-sm font-bold flex items-center gap-2.5 transition-all cursor-pointer {showFavouritesOnly ? 'bg-rose-500 text-white border-rose-500 shadow-lg shadow-rose-500/20' : 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 hover:border-neutral-400'}"
					>
						<Heart size={18} class={showFavouritesOnly ? 'fill-current' : ''} />
						Saved Favourites ({favouriteIds.length})
					</button>
				</div>
			</div>

			<div class="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
				<div class="p-6 rounded-3xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/5 dark:border-white/10 flex flex-col justify-between">
					<div class="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center mb-4">
						<Clock size={20} />
					</div>
					<div>
						<div class="text-3xl font-black tracking-tight">35 Mins</div>
						<p class="text-xs text-neutral-500 dark:text-neutral-400 font-semibold mt-1">Avg. Emergency Arrival across Calicut City</p>
					</div>
				</div>

				<div class="p-6 rounded-3xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/5 dark:border-white/10 flex flex-col justify-between">
					<div class="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center mb-4">
						<ShieldCheck size={20} />
					</div>
					<div>
						<div class="text-3xl font-black tracking-tight">120+ Pros</div>
						<p class="text-xs text-neutral-500 dark:text-neutral-400 font-semibold mt-1">Police-verified agencies & technicians</p>
					</div>
				</div>

				<div class="sm:col-span-2 p-6 rounded-3xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-transparent border border-amber-500/20 flex items-center justify-between gap-4">
					<div>
						<span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-500 block mb-1">Active Coverage</span>
						<h4 class="font-bold text-base">Mavoor Rd • Nadakkavu • Thondayad • West Hill • Palayam</h4>
						<p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">Pay online or pay after service completion</p>
					</div>
					<div class="w-12 h-12 rounded-2xl bg-amber-500 text-black flex items-center justify-center flex-shrink-0 font-black">
						<Award size={24} />
					</div>
				</div>
			</div>
		</div>
	</section>

	<!-- 2. SAVED FAVOURITES BAR (1-Tap Instant Re-Book) -->
	{#if allFavourites.length > 0}
		<section in:fly={{ y: -10, duration: 300 }} class="rounded-3xl p-6 backdrop-blur-2xl bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20">
			<div class="flex items-center justify-between mb-4">
				<div class="flex items-center gap-2">
					<Heart size={18} class="text-rose-500 fill-rose-500" />
					<h2 class="text-lg font-extrabold tracking-tight">Your Favourites — Book Again in 1 Tap</h2>
				</div>
				<span class="text-xs font-bold text-neutral-500 dark:text-neutral-400">Saved for next time</span>
			</div>

			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
				{#each allFavourites as fav (fav.id)}
					<div in:scale={{ duration: 200 }} class="flex items-center justify-between p-4 rounded-2xl bg-white/80 dark:bg-neutral-900/80 border border-white/40 dark:border-white/10 shadow-sm">
						<div>
							<span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-500">
								{'category' in fav ? fav.category : 'Famous Agency'}
							</span>
							<h4 class="font-bold text-sm mt-1">{fav.name}</h4>
							<p class="text-xs text-neutral-500">{fav.location}</p>
						</div>
						<div class="flex items-center gap-2">
							<button
								onclick={() => handleInstantBook(fav)}
								class="px-3.5 py-2 rounded-xl bg-black dark:bg-white text-white dark:text-black text-xs font-bold hover:scale-105 transition-transform cursor-pointer"
							>
								Book Now
							</button>
							<button
								onclick={() => toggleFavourite(fav.id)}
								class="p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer"
								title="Remove from favourites"
							>
								<Heart size={16} class="fill-current" />
							</button>
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- 3. SUMMARY OF ALL SERVICES -->
	<section class="space-y-6">
		<div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
			<div>
				<h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Summary of Services</h2>
				<p class="text-neutral-500 dark:text-neutral-400 text-sm">Select a category to filter our top agencies and independent specialists</p>
			</div>
			{#if selectedCategory !== 'All'}
				<button onclick={() => (selectedCategory = 'All')} class="text-xs font-bold text-amber-600 dark:text-amber-400 underline cursor-pointer">
					Reset Filter (Show All)
				</button>
			{/if}
		</div>

		{#if errorText}
			<p role="alert" class="px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400">
				{errorText}
			</p>
		{/if}

		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
			{#each categories as cat (cat.code)}
				{@const Icon = categoryStyle(cat.code).icon}
				{@const isSelected = selectedCategory === cat.code}
				<button
					onclick={() => (selectedCategory = isSelected ? 'All' : cat.code)}
					class="text-left group p-7 rounded-3xl backdrop-blur-2xl transition-all duration-300 border cursor-pointer {isSelected ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white scale-[1.01] shadow-xl' : 'bg-white/75 dark:bg-neutral-900/60 border-white/60 dark:border-white/10 hover:-translate-y-1 hover:shadow-lg'}"
				>
					<div class="w-12 h-12 rounded-2xl bg-gradient-to-br {CATEGORY_TINTS[cat.code] ?? 'from-neutral-500/20 to-neutral-500/10 text-neutral-500'} flex items-center justify-center mb-6">
						<Icon size={24} strokeWidth={2.5} />
					</div>
					<h3 class="font-extrabold text-xl mb-2">{cat.name}</h3>
					<p class="text-sm {isSelected ? 'text-neutral-300 dark:text-neutral-700' : 'text-neutral-500 dark:text-neutral-400'} mb-5 leading-relaxed">
						{CATEGORY_BLURBS[cat.code] ?? `Verified ${cat.name.toLowerCase()} professionals near you`}
					</p>
					<span class="inline-block text-xs font-extrabold uppercase tracking-wider px-3.5 py-1.5 rounded-full {isSelected ? 'bg-white/20 text-white dark:bg-black/10 dark:text-black' : 'bg-black/5 dark:bg-white/5'}">
						{cat.serviceCount} {cat.serviceCount === 1 ? 'service' : 'services'}
					</span>
				</button>
			{/each}
		</div>
	</section>

	<!-- 4. MOST USED AGENCIES & PROFESSIONALS -->
	<section class="space-y-6">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
			<div>
				<div class="inline-flex items-center gap-1.5 text-amber-500 text-xs font-extrabold uppercase tracking-wider mb-1">
					<Flame size={15} /> Community Top Picks
				</div>
				<h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Most Used Pros & Agencies</h2>
				<p class="text-neutral-500 dark:text-neutral-400 text-sm">Frequently booked electricians, plumbers, AC mechanics & cleaners near you</p>
			</div>

			<div class="flex flex-wrap gap-2">
				{#each [{ code: 'All', label: 'All' }, ...categories.map((c) => ({ code: c.code, label: categoryStyle(c.code).label }))] as cat (cat.code)}
					<button
						onclick={() => (selectedCategory = cat.code)}
						class="px-5 py-2.5 rounded-full text-xs font-bold transition-all cursor-pointer {selectedCategory === cat.code ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm' : 'bg-white/70 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400'}"
					>
						{cat.label}
					</button>
				{/each}
			</div>
		</div>

		{#if loadingMostUsed && mostUsed.length === 0}
			<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2"><LoaderCircle size={14} class="animate-spin" /> Loading services…</p>
		{:else if filteredProviders.length === 0}
			<p class="text-sm font-semibold text-neutral-500">
				{showFavouritesOnly ? 'None of your favourites are in this list yet.' : 'No services in this category yet.'}
			</p>
		{/if}

		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6 transition-opacity {loadingMostUsed ? 'opacity-50' : ''}">
			{#each filteredProviders as pro (pro.id)}
				{@const isFav = favouriteIds.includes(pro.id)}
				<div in:fade={{ duration: 250 }} class="group rounded-3xl p-6 backdrop-blur-2xl bg-white/80 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between">
					<div>
						<div class="flex items-center justify-between gap-2 mb-4">
							<div class="flex items-center gap-2">
								<span class="px-3 py-1 rounded-full text-[11px] font-extrabold bg-black/5 dark:bg-white/10 flex items-center gap-1">
									{#if pro.providerType === 'Agency'}
										<Building2 size={12} /> Agency
									{:else}
										<UserCheck size={12} /> Individual Pro
									{/if}
								</span>
								{#if pro.tag}
									<span class="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
										{pro.tag}
									</span>
								{/if}
							</div>

							<button
								onclick={() => toggleFavourite(pro.id)}
								aria-label="Save to favourites"
								class="w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer {isFav ? 'bg-rose-500/10 text-rose-500 scale-110' : 'bg-black/5 dark:bg-white/5 text-neutral-400 hover:text-rose-500'}"
							>
								<Heart size={18} class={isFav ? 'fill-current' : ''} />
							</button>
						</div>

						<a href="/services/{pro.id}" class="block hover:text-amber-600 dark:hover:text-amber-400 transition-colors">
							<h3 class="font-extrabold text-lg mb-0.5">{pro.name}</h3>
						</a>
						<p class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-1">{pro.providerName}</p>
						<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5 mb-4">
							<MapPin size={13} /> {pro.location}, Kozhikode • <span class="text-neutral-900 dark:text-white font-bold">{pro.category}</span>
						</p>

						<div class="flex items-center gap-3 p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] mb-5">
							<div class="flex items-center gap-1 text-amber-500 font-extrabold text-sm">
								<Star size={15} class="fill-amber-500" /> {pro.rating}
							</div>
							<span class="text-neutral-300 dark:text-neutral-700">|</span>
							<span class="text-xs font-bold text-neutral-600 dark:text-neutral-300">{pro.reviews.toLocaleString('en-IN')} reviews</span>
								<span class="text-neutral-300 dark:text-neutral-700">|</span>
								<span class="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1"><Clock size={12} /> {pro.duration}</span>
						</div>
					</div>

					<div class="flex items-center justify-between pt-3 border-t border-neutral-200/50 dark:border-neutral-800/60">
						<div>
							<span class="text-[10px] uppercase font-bold text-neutral-400 block">Starts from</span>
							<span class="text-xl font-black">{formatPrice(pro.price)}</span>
						</div>

						<button
							onclick={() => handleInstantBook(pro)}
							class="px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
						>
							Book Now <ArrowRight size={14} strokeWidth={3} />
						</button>
					</div>
				</div>
			{/each}
		</div>
	</section>

	<!-- 5. FAMOUS AGENCIES SPOTLIGHT -->
	<section class="space-y-6">
		<div>
			<div class="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 text-xs font-extrabold uppercase tracking-wider mb-1">
				<ShieldCheck size={16} /> Verified Institutional Partners
			</div>
			<h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">Famous Agencies in Kozhikode</h2>
			<p class="text-neutral-500 dark:text-neutral-400 text-sm">Large-scale, certified service agencies for full-house projects, annual maintenance & commercial needs</p>
		</div>

		<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
			{#each agencies as agency (agency.id)}
				{@const isFav = favouriteIds.includes(agency.id)}
				<div class="rounded-[2rem] p-7 backdrop-blur-3xl bg-gradient-to-b from-white/90 to-white/60 dark:from-neutral-900/80 dark:to-neutral-900/40 border border-white/60 dark:border-white/10 shadow-md flex flex-col justify-between">
					<div>
						<div class="flex items-center justify-between mb-4">
							<span class="px-3.5 py-1 rounded-full text-xs font-extrabold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
								<CheckCircle2 size={13} /> {agency.tag ?? 'Verified Agency'}
							</span>

							<button
								onclick={() => toggleFavourite(agency.id)}
								aria-label="Favourite Agency"
								class="w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer {isFav ? 'bg-rose-500/10 text-rose-500 scale-110' : 'bg-black/5 dark:bg-white/5 text-neutral-400 hover:text-rose-500'}"
							>
								<Heart size={18} class={isFav ? 'fill-current' : ''} />
							</button>
						</div>

						<h3 class="text-xl font-black tracking-tight mb-1">{agency.providerName}</h3>
						<a href="/services/{agency.id}" class="block text-sm font-bold text-amber-600 dark:text-amber-400 hover:underline mb-2">{agency.name}</a>
						<p class="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed mb-6 line-clamp-3">
							{agency.description}
						</p>

						<div class="space-y-2.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-6">
							<div class="flex items-center justify-between py-2 border-b border-black/5 dark:border-white/5">
								<span>Starts from</span>
								<span class="text-neutral-900 dark:text-white font-bold">{formatPrice(agency.price)} • {agency.duration}</span>
							</div>
							<div class="flex items-center justify-between py-2 border-b border-black/5 dark:border-white/5">
								<span>Headquarters</span>
								<span class="text-neutral-900 dark:text-white font-bold">{agency.location}, Kozhikode</span>
							</div>
							<div class="flex items-center justify-between py-2">
								<span>Customer Rating</span>
								<span class="text-amber-500 font-extrabold flex items-center gap-1">
									<Star size={14} class="fill-amber-500" /> {agency.rating} ({agency.reviews} reviews)
								</span>
							</div>
						</div>
					</div>

					<button
						onclick={() => handleInstantBook(agency)}
						class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
					>
						Book Agency Now <ArrowRight size={15} />
					</button>
				</div>
			{/each}
		</div>
	</section>
</div>
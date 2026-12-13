<!-- src/routes/(app)/services/+page.svelte -->
<script lang="ts">
	import { goto, replaceState } from '$app/navigation';
	import { fade } from 'svelte/transition';
	import {
		Search,
		MapPin,
		ChevronDown,
		Star,
		Clock,
		Building2,
		UserCheck,
		ArrowRight,
		LayoutGrid,
		LoaderCircle,
		ArrowUpDown,
		CalendarCheck,
		X
	} from 'lucide-svelte';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { listAddresses, listLocalities, type Locality } from '#lib/api/me.ts';
	import {
		formatPrice,
		listCategories,
		listServices,
		type Category,
		type ServiceItem,
		type ServiceQuery,
		type ServiceSort
	} from '#lib/api/catalogue.ts';
	import { categoryStyle } from '#lib/catalogue-style.ts';
	import { booking } from '#lib/state/booking.svelte.ts';

	const PAGE_SIZE = 12;
	const SORTS: { value: ServiceSort; label: string }[] = [
		{ value: 'rating', label: 'Top rated' },
		{ value: 'popular', label: 'Most booked' },
		{ value: 'price_asc', label: 'Price: low to high' },
		{ value: 'price_desc', label: 'Price: high to low' }
	];
	type ProviderFilter = 'All' | 'Agency' | 'Individual';

	// Filters start from the link, e.g. /services?category=plumbing&sort=price_asc&locality=2&today=1
	const start = page.url.searchParams;
	const startLocality = start.get('locality'); // a locality id, 'all', or not set (= your saved area)

	let localities = $state<Locality[]>([]);
	let categories = $state<Category[]>([]);

	let selectedLocality = $state<number | ''>(startLocality && startLocality !== 'all' ? Number(startLocality) || '' : '');
	let selectedCategory = $state(start.get('category') ?? 'All');
	let providerFilter = $state<ProviderFilter>(
		start.get('type') === 'agency' ? 'Agency' : start.get('type') === 'individual' ? 'Individual' : 'All'
	);
	let searchQuery = $state(start.get('q') ?? '');
	let debouncedQuery = $state((start.get('q') ?? '').trim());
	let sort = $state<ServiceSort>(SORTS.find((o) => o.value === start.get('sort'))?.value ?? 'rating');
	let todayOnly = $state(start.get('today') === '1');
	// Wait for the saved address before the first search, unless the link already picked a location.
	let localityReady = $state(startLocality !== null);

	let services = $state<ServiceItem[]>([]);
	let total = $state(0);
	let loading = $state(true);
	let loadingMore = $state(false);
	let errorText = $state('');

	const selectedLocationName = $derived(
		localities.find((l) => l.id === selectedLocality)?.name ?? 'All Kozhikode'
	);

	const query = $derived<ServiceQuery>({
		category: selectedCategory === 'All' ? undefined : selectedCategory,
		providerType: providerFilter === 'All' ? undefined : (providerFilter.toLowerCase() as 'agency' | 'individual'),
		locality: selectedLocality === '' ? undefined : selectedLocality,
		q: debouncedQuery || undefined,
		availableToday: todayOnly ? true : undefined,
		sort
	});

	// Wait until typing pauses before searching.
	$effect(() => {
		const q = searchQuery;
		const timer = setTimeout(() => (debouncedQuery = q.trim()), 250);
		return () => clearTimeout(timer);
	});

	// Keep the filters in the address bar (without adding history entries), so reload,
	// Back from a service and shared links keep them.
	$effect(() => {
		if (!localityReady) return;
		const params = new URLSearchParams();
		if (query.category) params.set('category', query.category);
		if (query.q) params.set('q', query.q);
		if (query.providerType) params.set('type', query.providerType);
		params.set('locality', query.locality === undefined ? 'all' : String(query.locality));
		if (query.sort && query.sort !== 'rating') params.set('sort', query.sort);
		if (query.availableToday) params.set('today', '1');
		const target = `/services?${params}`;
		if (target !== window.location.pathname + window.location.search) replaceState(target, {});
	});

	// Reload the first page whenever a filter changes; ignore answers to older requests.
	let requestNo = 0;
	$effect(() => {
		if (!localityReady) return;
		const q = { ...query, limit: PAGE_SIZE, offset: 0 };
		const mine = ++requestNo;
		loading = true;
		loadingMore = false;
		errorText = '';
		listServices(q)
			.then((result) => {
				if (mine !== requestNo) return;
				services = result.items;
				total = result.total;
			})
			.catch((e) => {
				if (mine === requestNo) errorText = errorMessage(e);
			})
			.finally(() => {
				if (mine === requestNo) loading = false;
			});
	});

	async function loadMore() {
		const mine = requestNo;
		loadingMore = true;
		try {
			const result = await listServices({ ...query, limit: PAGE_SIZE, offset: services.length });
			if (mine !== requestNo) return;
			const seen = new Set(services.map((s) => s.id));
			services = [...services, ...result.items.filter((s) => !seen.has(s.id))];
			total = result.total;
		} catch (e) {
			if (mine === requestNo) errorText = errorMessage(e);
		} finally {
			if (mine === requestNo) loadingMore = false;
		}
	}

	onMount(async () => {
		const savedArea = localityReady
			? Promise.resolve(null)
			: listAddresses()
					.then((list) => (list.find((a) => a.isDefault) ?? list[0])?.localityId ?? null)
					.catch(() => null);
		try {
			[localities, categories] = await Promise.all([listLocalities(), listCategories()]);
		} catch (e) {
			errorText = errorMessage(e);
		}
		if (!localityReady) {
			const area = await savedArea;
			if (area !== null) selectedLocality = area;
			localityReady = true;
		}
	});

	const hasActiveFilters = $derived(
		selectedLocality !== '' ||
			selectedCategory !== 'All' ||
			providerFilter !== 'All' ||
			todayOnly ||
			sort !== 'rating' ||
			searchQuery.trim().length > 0
	);

	function resetFilters() {
		selectedLocality = '';
		selectedCategory = 'All';
		providerFilter = 'All';
		todayOnly = false;
		sort = 'rating';
		searchQuery = '';
	}

	function handleBookNow(service: ServiceItem) {
		booking.selectService(service);
		goto(`/slot-select?service=${service.id}`);
	}
</script>

<div class="w-full space-y-8">
	<!-- 1. CLEAN OPEN HEADER: TITLE + LOCATION + SEARCH -->
	<section class="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
		<div>
			<h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight">Services</h1>
			<p class="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 mt-1.5">
				Verified agencies & professionals serving
				<span class="font-bold text-neutral-900 dark:text-white">{selectedLocationName}</span>
			</p>
		</div>

		<!-- Flex-aligned Location Selector & Search Bar -->
		<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
			<!-- Location Selector -->
			<div
				class="flex items-center gap-2.5 px-4 h-12 rounded-2xl backdrop-blur-2xl bg-white/80 dark:bg-neutral-900/75 border border-black/10 dark:border-white/10 shadow-sm sm:w-56"
			>
				<MapPin size={17} class="text-amber-500 shrink-0" />
				<select
					bind:value={selectedLocality}
					aria-label="Select service location"
					class="w-full bg-transparent text-sm font-bold focus:outline-none cursor-pointer appearance-none"
				>
					<option value="" class="bg-white dark:bg-neutral-900 text-black dark:text-white">All Kozhikode</option>
					{#each localities as loc}
						<option value={loc.id} class="bg-white dark:bg-neutral-900 text-black dark:text-white">
							{loc.name}
						</option>
					{/each}
				</select>
				<ChevronDown size={16} class="text-neutral-400 shrink-0 pointer-events-none" />
			</div>

			<!-- Search Input -->
			<div
				class="flex items-center gap-2.5 px-4 h-12 rounded-2xl backdrop-blur-2xl bg-white/80 dark:bg-neutral-900/75 border border-black/10 dark:border-white/10 shadow-sm flex-1 sm:w-80 focus-within:ring-2 focus-within:ring-black dark:focus-within:ring-white transition-all"
			>
				<Search size={17} class="text-neutral-400 shrink-0" />
				<input
					type="text"
					bind:value={searchQuery}
					placeholder="Search agency, electrician, plumber..."
					class="w-full bg-transparent text-sm font-medium focus:outline-none placeholder:text-neutral-400"
				/>
				{#if searchQuery}
					<button
						onclick={() => (searchQuery = '')}
						class="text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
						aria-label="Clear search"
					>
						<X size={15} />
					</button>
				{/if}
			</div>
		</div>
	</section>

	<!-- 2. COMPACT, STRAIGHTFORWARD FILTER STRIP -->
	<section
		class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 py-4 px-5 rounded-3xl backdrop-blur-2xl bg-white/70 dark:bg-neutral-900/55 border border-white/60 dark:border-white/10 shadow-sm"
	>
		<!-- Category Pills -->
		<div class="flex flex-wrap items-center gap-2">
			{#each [{ code: 'All', label: 'All Services', Icon: LayoutGrid }, ...categories.map((c) => ({ code: c.code, label: categoryStyle(c.code).label, Icon: categoryStyle(c.code).icon }))] as cat (cat.code)}
				{@const Icon = cat.Icon}
				{@const isActive = selectedCategory === cat.code}
				<button
					onclick={() => (selectedCategory = cat.code)}
					class="px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer {isActive
						? 'bg-black text-white dark:bg-white dark:text-black shadow-md'
						: 'bg-black/[0.04] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10'}"
				>
					<Icon size={15} />
					{cat.label}
				</button>
			{/each}
		</div>

		<!-- Compact Segmented Control -->
		<div class="flex flex-wrap items-center gap-3 self-start lg:self-auto">
			<button
				onclick={() => (todayOnly = !todayOnly)}
				aria-pressed={todayOnly}
				class="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer {todayOnly
					? 'bg-emerald-600 text-white shadow-sm'
					: 'bg-black/[0.05] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white'}"
			>
				<CalendarCheck size={14} /> Available today
			</button>

			<label
				class="flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-xs font-bold text-neutral-600 dark:text-neutral-300"
			>
				<ArrowUpDown size={14} class="shrink-0" />
				<span class="sr-only">Sort by</span>
				<select bind:value={sort} aria-label="Sort by" class="bg-transparent focus:outline-none cursor-pointer">
					{#each SORTS as opt (opt.value)}
						<option value={opt.value} class="bg-white dark:bg-neutral-900 text-black dark:text-white">{opt.label}</option>
					{/each}
				</select>
			</label>

			<div
				class="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] w-fit"
			>
				{#each [
					{ id: 'All', label: 'All' },
					{ id: 'Agency', label: 'Agencies' },
					{ id: 'Individual', label: 'Persons' }
				] as opt}
					<button
						onclick={() => (providerFilter = opt.id as 'All' | 'Agency' | 'Individual')}
						class="px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer {providerFilter === opt.id
							? 'bg-white dark:bg-neutral-800 text-black dark:text-white shadow-sm'
							: 'text-neutral-500 hover:text-black dark:hover:text-white'}"
					>
						{opt.label}
					</button>
				{/each}
			</div>

			{#if hasActiveFilters}
				<button
					onclick={resetFilters}
					class="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap cursor-pointer"
				>
					Reset
				</button>
			{/if}
		</div>
	</section>

	<!-- 3. RESULTS COUNT -->
	<div class="flex items-center justify-between px-1">
		<span class="text-sm font-semibold text-neutral-500 dark:text-neutral-400">
			{#if loading}
				<span class="inline-flex items-center gap-2"><LoaderCircle size={14} class="animate-spin" /> Loading services…</span>
			{:else}
				Showing <strong class="text-neutral-900 dark:text-white">{services.length}</strong>
				{#if total > services.length}of <strong class="text-neutral-900 dark:text-white">{total}</strong>{/if}
				{total === 1 ? 'service' : 'services'}
			{/if}
		</span>
	</div>

	{#if errorText}
		<p role="alert" class="px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400">
			{errorText}
		</p>
	{/if}

	<!-- 4. SPACIOUS 3-COLUMN SERVICE CATALOG GRID -->
	{#if !loading && !errorText && services.length === 0}
		<div
			class="rounded-[2rem] p-16 text-center backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 space-y-3"
		>
			<p class="text-xl font-extrabold">No services found serving {selectedLocationName}</p>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Try switching location to "All Kozhikode", turning off "Available today" or clearing your search.
			</p>
			<button
				onclick={resetFilters}
				class="mt-3 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold cursor-pointer"
			>
				Show All Services
			</button>
		</div>
	{:else}
		<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 transition-opacity {loading ? 'opacity-50' : ''}">
			{#each services as service (service.id)}
				{@const theme = categoryStyle(service.categoryCode)}
				{@const CatIcon = theme.icon}

				<div
					in:fade={{ duration: 200 }}
					class="group rounded-[2rem] p-5 backdrop-blur-2xl bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
				>
					<div>
						<!-- Visual Category Banner -->
						<div
							class="h-32 rounded-2xl bg-gradient-to-br {theme.bg} bg-neutral-100/80 dark:bg-neutral-800/50 p-4 flex flex-col justify-between mb-5 relative overflow-hidden"
						>
							{#if service.coverPhoto}
								<img src={service.coverPhoto} alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover" />
							{/if}
							<!-- Top Row: Provider Type & Rating -->
							<div class="flex items-center justify-between gap-2 relative z-10">
								<span
									class="px-3 py-1 rounded-full text-[11px] font-bold backdrop-blur-md bg-white/85 dark:bg-black/50 border border-black/5 dark:border-white/10 flex items-center gap-1.5"
								>
									{#if service.providerType === 'Agency'}
										<Building2 size={12} /> Agency
									{:else}
										<UserCheck size={12} /> Person
									{/if}
								</span>

								<span
									class="px-2.5 py-1 rounded-full text-[11px] font-extrabold backdrop-blur-md bg-white/85 dark:bg-black/50 text-amber-600 dark:text-amber-400 flex items-center gap-1"
								>
									<Star size={12} class="fill-current" /> {service.rating}
								</span>
							</div>

							<!-- Bottom Row: Category Icon & Tag -->
							<div class="flex items-end justify-between relative z-10">
								<div
									class="w-10 h-10 rounded-xl bg-white/90 dark:bg-neutral-900/90 shadow-sm flex items-center justify-center {theme.iconColor}"
								>
									<CatIcon size={20} strokeWidth={2.2} />
								</div>
								<span class="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
									{service.tag ?? ''}
								</span>
							</div>
						</div>

						<!-- Title & Provider Info -->
						<a
							href="/services/{service.id}"
							class="block group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors"
						>
							<h3 class="font-extrabold text-lg tracking-tight leading-snug mb-1">
								{service.name}
							</h3>
						</a>

						<p class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
							{service.providerName}
						</p>

						<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-3">
							<span class="flex items-center gap-1"><MapPin size={13} /> {service.location}</span>
							<span>•</span>
							<span class="flex items-center gap-1"><Clock size={13} /> {service.duration}</span>
							{#if service.availableToday}
								<span>•</span>
								<span class="font-bold text-emerald-600 dark:text-emerald-400">Available today</span>
							{/if}
						</div>

						<p class="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed mb-6">
							{service.description}
						</p>
					</div>

					<!-- Price & Instant Book Action -->
					<div class="flex items-center justify-between pt-4 border-t border-black/[0.06] dark:border-white/10">
						<div>
							<span class="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
								Fixed Price
							</span>
							<span class="text-2xl font-black tracking-tight">{formatPrice(service.price)}</span>
						</div>

						<button
							onclick={() => handleBookNow(service)}
							class="px-5 py-2.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-extrabold flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer"
						>
							Book Now <ArrowRight size={14} strokeWidth={3} />
						</button>
					</div>
				</div>
			{/each}
		</div>

		{#if !loading && services.length < total}
			<div class="flex justify-center pt-2">
				<button
					onclick={loadMore}
					disabled={loadingMore}
					class="px-8 py-3.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-sm font-extrabold flex items-center gap-2 hover:bg-black/10 dark:hover:bg-white/15 disabled:opacity-50 transition-colors cursor-pointer"
				>
					{#if loadingMore}
						<LoaderCircle size={16} class="animate-spin" /> Loading…
					{:else}
						Load more ({total - services.length} more)
					{/if}
				</button>
			</div>
		{/if}
	{/if}
</div>
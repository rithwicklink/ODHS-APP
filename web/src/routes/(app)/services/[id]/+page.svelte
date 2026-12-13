<!-- src/routes/(app)/services/[id]/+page.svelte -->
<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { fade } from 'svelte/transition';
	import {
		ArrowLeft,
		ArrowRight,
		Star,
		Clock,
		MapPin,
		Building2,
		UserCheck,
		CheckCircle2,
		ShieldCheck,
		Users,
		Award,
		CalendarCheck,
		LoaderCircle
	} from 'lucide-svelte';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import { formatPrice, getService, type ServiceDetail } from '#lib/api/catalogue.ts';
	import { categoryStyle } from '#lib/catalogue-style.ts';
	import { booking } from '#lib/state/booking.svelte.ts';

	let service = $state<ServiceDetail | null>(null);
	let loading = $state(true);
	let notFound = $state(false);
	let errorText = $state('');

	$effect(() => {
		const slug = page.params.id ?? '';
		loading = true;
		notFound = false;
		errorText = '';
		getService(slug)
			.then((s) => (service = s))
			.catch((e) => {
				service = null;
				if (e instanceof ApiError && e.status === 404) notFound = true;
				else errorText = errorMessage(e);
			})
			.finally(() => (loading = false));
	});

	const theme = $derived(service ? categoryStyle(service.categoryCode) : null);

	const joinedYear = $derived(service ? new Date(service.provider.joinedAt).getFullYear() : null);

	function handleBookNow() {
		if (!service) return;
		booking.selectService(service);
		goto(`/slot-select?service=${service.id}`);
	}
</script>

<div class="w-full space-y-8">
	<a
		href="/services"
		class="inline-flex items-center gap-2 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
	>
		<ArrowLeft size={16} /> Back to Services
	</a>

	{#if loading && !service}
		<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
			<LoaderCircle size={16} class="animate-spin" /> Loading service…
		</p>
	{:else if notFound}
		<div
			class="rounded-[2rem] p-16 text-center backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 space-y-3"
		>
			<p class="text-xl font-extrabold">This service isn’t available</p>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">It may have been removed, or the link is wrong.</p>
			<a
				href="/services"
				class="inline-block mt-3 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold"
			>
				Browse all services
			</a>
		</div>
	{:else if errorText}
		<p
			role="alert"
			class="px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400"
		>
			{errorText}
		</p>
	{:else if service && theme}
		{@const CatIcon = theme.icon}
		<div in:fade={{ duration: 200 }} class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
			<!-- Left: service details -->
			<div class="lg:col-span-8 space-y-6">
				<section
					class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-6"
				>
					<div class="h-36 rounded-2xl bg-gradient-to-br {theme.bg} bg-neutral-100/80 dark:bg-neutral-800/50 p-5 flex items-end justify-between">
						<div
							class="w-14 h-14 rounded-2xl bg-white/90 dark:bg-neutral-900/90 shadow-sm flex items-center justify-center {theme.iconColor}"
						>
							<CatIcon size={28} strokeWidth={2.2} />
						</div>
						{#if service.tag}
							<span
								class="px-3 py-1 rounded-full text-xs font-bold backdrop-blur-md bg-white/85 dark:bg-black/50 text-amber-600 dark:text-amber-400"
							>
								{service.tag}
							</span>
						{/if}
					</div>

					<div class="space-y-2">
						<span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-500">{service.category}</span>
						<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">{service.name}</h1>
						<div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold text-neutral-500 dark:text-neutral-400">
							<span class="flex items-center gap-1 text-amber-600 dark:text-amber-400">
								<Star size={15} class="fill-current" />
								{service.rating}
								<span class="text-neutral-500 dark:text-neutral-400">({service.reviews.toLocaleString('en-IN')} reviews)</span>
							</span>
							<span class="flex items-center gap-1"><Clock size={15} /> {service.duration}</span>
							<span class="flex items-center gap-1"><MapPin size={15} /> {service.location}, {service.city}</span>
						</div>
					</div>

					<p class="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed">
						{service.description}
					</p>

					{#if service.inclusions.length > 0}
						<div class="space-y-3">
							<h2 class="font-extrabold text-lg">What’s included</h2>
							<ul class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
								{#each service.inclusions as item}
									<li class="flex items-start gap-2.5 p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-sm font-medium">
										<CheckCircle2 size={17} class="text-emerald-500 shrink-0 mt-0.5" />
										{item}
									</li>
								{/each}
							</ul>
						</div>
					{/if}
				</section>

				<!-- Provider card -->
				<section
					class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5"
				>
					<div class="flex items-center justify-between gap-3">
						<div>
							<span class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Provided by</span>
							<h2 class="text-xl font-black tracking-tight">{service.provider.name}</h2>
						</div>
						<span class="px-3 py-1 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 flex items-center gap-1.5">
							{#if service.provider.type === 'Agency'}
								<Building2 size={13} /> Agency
							{:else}
								<UserCheck size={13} /> Individual Pro
							{/if}
						</span>
					</div>

					<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-semibold">
						<div class="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
							<Star size={16} class="text-amber-500" />
							<span class="block text-neutral-500">Rating</span>
							<span class="block text-sm font-extrabold">
								{service.provider.rating} ({service.provider.ratingCount.toLocaleString('en-IN')})
							</span>
						</div>
						<div class="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
							<MapPin size={16} class="text-emerald-500" />
							<span class="block text-neutral-500">Based in</span>
							<span class="block text-sm font-extrabold">{service.provider.locality}</span>
						</div>
						{#if service.provider.staffCount}
							<div class="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
								<Users size={16} class="text-blue-500" />
								<span class="block text-neutral-500">Team</span>
								<span class="block text-sm font-extrabold">{service.provider.staffCount} staff</span>
							</div>
						{/if}
						{#if service.provider.experienceYears}
							<div class="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
								<Award size={16} class="text-purple-500" />
								<span class="block text-neutral-500">Experience</span>
								<span class="block text-sm font-extrabold">{service.provider.experienceYears} years</span>
							</div>
						{/if}
						<div class="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
							<CalendarCheck size={16} class="text-neutral-500" />
							<span class="block text-neutral-500">On Need since</span>
							<span class="block text-sm font-extrabold">{joinedYear}</span>
						</div>
					</div>

					<p class="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
						<ShieldCheck size={14} class="text-emerald-500 shrink-0" /> Verified by Need
					</p>
				</section>
			</div>

			<!-- Right: price & book -->
			<aside
				class="lg:col-span-4 lg:sticky lg:top-28 rounded-[2rem] p-6 sm:p-7 backdrop-blur-3xl bg-white/85 dark:bg-neutral-900/70 border border-white/60 dark:border-white/10 shadow-xl space-y-5"
			>
				<div>
					<span class="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block">Fixed Price</span>
					<span class="text-4xl font-black tracking-tight">{formatPrice(service.price)}</span>
					<p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">No visiting or platform fee</p>
				</div>

				<div class="space-y-2.5 py-4 border-y border-black/5 dark:border-white/10 text-xs font-semibold">
					<div class="flex justify-between">
						<span class="text-neutral-500">Duration</span>
						<span class="font-bold text-neutral-900 dark:text-white">{service.duration}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-neutral-500">Today</span>
						<span class="font-bold {service.availableToday ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'}">
							{service.availableToday ? 'Available today' : 'Book for a later day'}
						</span>
					</div>
				</div>

				<button
					onclick={handleBookNow}
					class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all shadow-lg cursor-pointer"
				>
					Book Now <ArrowRight size={18} />
				</button>

				<p class="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-center gap-1.5 text-center">
					<ShieldCheck size={14} class="text-emerald-500 shrink-0" />
					Free cancellation up to 2 hours before the slot
				</p>
			</aside>
		</div>
	{/if}
</div>

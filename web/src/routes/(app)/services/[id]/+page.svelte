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
		LoaderCircle,
		MessageSquareText
	} from 'lucide-svelte';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import {
		cancellationText,
		feesText,
		formatPrice,
		getService,
		listReviews,
		totalPrice,
		type Review,
		type ReviewPage,
		type ServiceDetail,
		type ServiceItem
	} from '#lib/api/catalogue.ts';
	import { categoryStyle } from '#lib/catalogue-style.ts';
	import { booking } from '#lib/state/booking.svelte.ts';

	let service = $state<ServiceDetail | null>(null);
	let loading = $state(true);
	let notFound = $state(false);
	let errorText = $state('');
	let activePhoto = $state(0);

	const REVIEWS_PAGE = 5;
	let reviewPage = $state<ReviewPage | null>(null);
	let reviews = $state<Review[]>([]);
	let reviewsLoading = $state(false);
	let reviewsError = $state('');

	$effect(() => {
		const slug = page.params.id ?? '';
		loading = true;
		notFound = false;
		errorText = '';
		activePhoto = 0;
		reviewPage = null;
		reviews = [];
		reviewsError = '';
		listReviews(slug, REVIEWS_PAGE)
			.then((r) => {
				if (page.params.id !== slug) return;
				reviewPage = r;
				reviews = r.items;
			})
			.catch((e) => {
				if (!(e instanceof ApiError && e.status === 404)) reviewsError = errorMessage(e);
			});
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

	async function moreReviews() {
		if (!service) return;
		const slug = service.id;
		reviewsLoading = true;
		try {
			const next = await listReviews(slug, REVIEWS_PAGE, reviews.length);
			if (service?.id !== slug) return;
			reviews = [...reviews, ...next.items];
		} catch (e) {
			reviewsError = errorMessage(e);
		} finally {
			reviewsLoading = false;
		}
	}

	const reviewDate = (iso: string) =>
		new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

	function book(item: ServiceItem) {
		booking.selectService(item);
		goto(`/slot-select?service=${item.id}`);
	}

	function handleBookNow() {
		if (service) book(service);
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
					{#if service.photos.length > 0}
						{@const photo = service.photos[Math.min(activePhoto, service.photos.length - 1)]}
						<figure class="space-y-3">
							<div class="relative h-64 sm:h-80 rounded-2xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
								<img src={photo.url} alt={photo.caption ?? service.name} class="w-full h-full object-cover" />
								{#if service.tag}
									<span class="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold backdrop-blur-md bg-white/85 dark:bg-black/50 text-amber-600 dark:text-amber-400">
										{service.tag}
									</span>
								{/if}
							</div>
							{#if photo.caption}
								<figcaption class="text-xs font-semibold text-neutral-500">{photo.caption}</figcaption>
							{/if}
							{#if service.photos.length > 1}
								<div class="flex gap-2 overflow-x-auto pb-1">
									{#each service.photos as thumb, i (thumb.url)}
										<button
											onclick={() => (activePhoto = i)}
											aria-label="Show photo {i + 1}"
											class="w-20 h-16 shrink-0 rounded-xl overflow-hidden border-2 cursor-pointer {i === activePhoto ? 'border-amber-500' : 'border-transparent opacity-70 hover:opacity-100'}"
										>
											<img src={thumb.url} alt="" class="w-full h-full object-cover" />
										</button>
									{/each}
								</div>
							{/if}
						</figure>
					{:else}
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
					{/if}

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
							<span class="block text-[11px] text-neutral-500">
								Serves {service.provider.serviceAreaCount}
								{service.provider.serviceAreaCount === 1 ? 'area' : 'areas'}
							</span>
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

				<!-- Reviews -->
				<section
					class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5"
				>
					<h2 class="font-extrabold text-lg flex items-center gap-2">
						<MessageSquareText size={18} class="text-amber-500" /> Customer reviews
					</h2>

					{#if reviewsError}
						<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{reviewsError}</p>
					{:else if !reviewPage}
						<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
							<LoaderCircle size={14} class="animate-spin" /> Loading reviews…
						</p>
					{:else if reviewPage.summary.count === 0}
						<p class="text-sm text-neutral-500 dark:text-neutral-400">
							No reviews yet. Reviews appear here after customers complete a booking.
						</p>
					{:else}
						{@const summary = reviewPage.summary}
						<div class="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-6 items-center">
							<div class="text-center sm:pr-6 sm:border-r border-black/5 dark:border-white/10">
								<div class="text-4xl font-black">{summary.average.toFixed(1)}</div>
								<div class="flex justify-center gap-0.5 text-amber-500 my-1" aria-hidden="true">
									{#each [1, 2, 3, 4, 5] as n}
										<Star size={14} class={n <= Math.round(summary.average) ? 'fill-current' : 'opacity-30'} />
									{/each}
								</div>
								<div class="text-xs font-semibold text-neutral-500">
									{summary.count} {summary.count === 1 ? 'review' : 'reviews'}
								</div>
							</div>
							<div class="space-y-1.5">
								{#each ['5', '4', '3', '2', '1'] as const as stars}
									{@const n = summary.breakdown[stars]}
									<div class="flex items-center gap-2 text-xs font-semibold">
										<span class="w-6 text-neutral-500">{stars}★</span>
										<div class="flex-1 h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
											<div class="h-full bg-amber-500 rounded-full" style="width: {(n / summary.count) * 100}%"></div>
										</div>
										<span class="w-6 text-right text-neutral-500">{n}</span>
									</div>
								{/each}
							</div>
						</div>

						<ul class="divide-y divide-black/5 dark:divide-white/10">
							{#each reviews as review (review.id)}
								<li class="py-4 space-y-1.5">
									<div class="flex items-center justify-between gap-3">
										<span class="text-sm font-bold">{review.author}</span>
										<span class="text-xs text-neutral-500">{reviewDate(review.createdAt)}</span>
									</div>
									<div class="flex gap-0.5 text-amber-500" aria-label="{review.rating} out of 5 stars">
										{#each [1, 2, 3, 4, 5] as n}
											<Star size={13} class={n <= review.rating ? 'fill-current' : 'opacity-30'} />
										{/each}
									</div>
									{#if review.comment}
										<p class="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">{review.comment}</p>
									{/if}
								</li>
							{/each}
						</ul>

						{#if reviews.length < reviewPage.total}
							<button
								onclick={moreReviews}
								disabled={reviewsLoading}
								class="px-5 py-2.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-xs font-extrabold hover:bg-black/10 dark:hover:bg-white/15 disabled:opacity-50 cursor-pointer"
							>
								{reviewsLoading ? 'Loading…' : `Show more reviews (${reviewPage.total - reviews.length})`}
							</button>
						{/if}
					{/if}
				</section>

				<!-- More from this provider -->
				{#if service.moreFromProvider.length > 0}
					<section class="space-y-4">
						<h2 class="font-extrabold text-lg">More from {service.provider.name}</h2>
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
							{#each service.moreFromProvider as other (other.id)}
								{@const OtherIcon = categoryStyle(other.categoryCode).icon}
								<div
									class="rounded-3xl p-5 backdrop-blur-2xl bg-white/80 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm flex flex-col justify-between gap-4"
								>
									<div class="flex items-start gap-3">
										<div class="w-10 h-10 shrink-0 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center {categoryStyle(other.categoryCode).iconColor}">
											<OtherIcon size={18} />
										</div>
										<div class="min-w-0">
											<a href="/services/{other.id}" class="font-extrabold leading-snug hover:text-amber-600 dark:hover:text-amber-400">
												{other.name}
											</a>
											<p class="text-xs font-semibold text-neutral-500 flex items-center gap-2 mt-1">
												<span class="flex items-center gap-1 text-amber-600 dark:text-amber-400">
													<Star size={12} class="fill-current" /> {other.rating}
												</span>
												<span>•</span>
												<span>{other.duration}</span>
											</p>
										</div>
									</div>
									<div class="flex items-center justify-between">
										<span class="text-lg font-black">{formatPrice(other.price)}</span>
										<button
											onclick={() => book(other)}
											class="px-4 py-2 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-extrabold cursor-pointer"
										>
											Book Now
										</button>
									</div>
								</div>
							{/each}
						</div>
					</section>
				{/if}
			</div>

			<!-- Right: price & book -->
			<aside
				class="lg:col-span-4 lg:sticky lg:top-28 rounded-[2rem] p-6 sm:p-7 backdrop-blur-3xl bg-white/85 dark:bg-neutral-900/70 border border-white/60 dark:border-white/10 shadow-xl space-y-5"
			>
				<div>
					<span class="text-[11px] font-bold uppercase tracking-wider text-neutral-400 block">Fixed Price</span>
					<span class="text-4xl font-black tracking-tight">{formatPrice(service.price)}</span>
					<p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{feesText(service.policy)}</p>
				</div>

				<div class="space-y-2.5 py-4 border-y border-black/5 dark:border-white/10 text-xs font-semibold">
					<div class="flex justify-between">
						<span class="text-neutral-500">Duration</span>
						<span class="font-bold text-neutral-900 dark:text-white">{service.duration}</span>
					</div>
					{#if totalPrice(service) !== service.price}
						<div class="flex justify-between">
							<span class="text-neutral-500">Total with fees</span>
							<span class="font-bold text-neutral-900 dark:text-white">{formatPrice(totalPrice(service))}</span>
						</div>
					{/if}
					<div class="flex justify-between">
						<span class="text-neutral-500">Today</span>
						<span class="font-bold {service.availableToday ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'}">
							{service.availableToday ? 'Slots open today' : 'Book for a later day'}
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
					{cancellationText(service.policy)}
				</p>
			</aside>
		</div>
	{/if}
</div>

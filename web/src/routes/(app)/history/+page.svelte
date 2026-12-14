<!-- src/routes/(app)/history/+page.svelte -->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import { onMount } from 'svelte';
	import {
		Calendar,
		Clock,
		MapPin,
		KeyRound,
		RotateCcw,
		CheckCircle2,
		XCircle,
		Sparkles,
		ArrowRight,
		Hourglass,
		Wrench,
		UserCheck,
		LoaderCircle,
		CreditCard,
		Banknote,
		Star,
		ChevronRight
	} from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { formatPrice } from '#lib/api/catalogue.ts';
	import {
		cancelBooking,
		formatDate,
		formatTime,
		listBookings,
		paymentLabel,
		providerMissed,
		statusLabel,
		type Booking
	} from '#lib/api/bookings.ts';
	import { booking as bookingStore } from '#lib/state/booking.svelte.ts';

	const PAGE_SIZE = 10;
	const REFRESH_MS = 20_000;

	let view = $state<'upcoming' | 'past'>('upcoming');
	let bookings = $state<Booking[]>([]);
	let total = $state(0);
	let loading = $state(true);
	let loadingMore = $state(false);
	let errorText = $state('');

	// Cancel: which booking is asking "are you sure?", the optional reason, and progress.
	let cancelling = $state<string | null>(null);
	let cancelReason = $state('');
	let cancelBusy = $state(false);
	let cancelError = $state('');

	let requestNo = 0;
	async function load(quiet = false) {
		const mine = ++requestNo;
		if (!quiet) loading = true;
		try {
			// on a refresh, keep as many rows as are already shown
			const page = await listBookings(view, Math.max(PAGE_SIZE, quiet ? bookings.length : 0));
			if (mine !== requestNo) return;
			bookings = page.items;
			total = page.total;
			errorText = '';
			if (view === 'upcoming') bookingStore.upcomingCount = page.total;
		} catch (e) {
			if (mine === requestNo && !quiet) errorText = errorMessage(e);
		} finally {
			if (mine === requestNo) loading = false;
		}
	}

	async function loadMore() {
		const mine = requestNo;
		loadingMore = true;
		try {
			const page = await listBookings(view, PAGE_SIZE, bookings.length);
			if (mine !== requestNo) return;
			const seen = new Set(bookings.map((b) => b.code));
			bookings = [...bookings, ...page.items.filter((b) => !seen.has(b.code))];
			total = page.total;
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			loadingMore = false;
		}
	}

	$effect(() => {
		view; // reload when the tab changes
		bookings = [];
		cancelling = null;
		load();
	});

	// Accept / decline / start happen on the provider's side: check for changes regularly.
	onMount(() => {
		const timer = setInterval(() => {
			if (!document.hidden && !cancelling) load(true);
		}, REFRESH_MS);
		return () => clearInterval(timer);
	});

	function askCancel(code: string) {
		cancelling = code;
		cancelReason = '';
		cancelError = '';
	}

	async function confirmCancel(b: Booking) {
		cancelBusy = true;
		cancelError = '';
		try {
			await cancelBooking(b.code, cancelReason.trim() || undefined);
			cancelling = null;
			await load(true);
		} catch (e) {
			cancelError = errorMessage(e);
		} finally {
			cancelBusy = false;
		}
	}

	const isLate = (b: Booking) =>
		b.status === 'accepted' && !!b.freeCancellationUntil && Date.now() > Date.parse(b.freeCancellationUntil);

	const BADGE: Record<Booking['status'], string> = {
		searching: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
		accepted: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
		in_progress: 'bg-purple-500/15 text-purple-700 dark:text-purple-400',
		completed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
		cancelled: 'bg-red-500/15 text-red-600 dark:text-red-400'
	};
</script>

<div class="w-full space-y-8">
	<!-- Header & tabs -->
	<section class="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
		<div>
			<h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight">My Bookings</h1>
			<p class="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 mt-1.5">
				Track upcoming visits, see your start code, or book a professional again.
			</p>
		</div>

		<div class="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] w-fit" role="tablist">
			{#each [{ id: 'upcoming', label: 'Upcoming' }, { id: 'past', label: 'Past' }] as tab (tab.id)}
				<button
					role="tab"
					aria-selected={view === tab.id}
					onclick={() => (view = tab.id as 'upcoming' | 'past')}
					class="px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer {view === tab.id
						? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
						: 'text-neutral-500 hover:text-black dark:hover:text-white'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>
	</section>

	{#if errorText}
		<p role="alert" class="px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400">
			{errorText}
		</p>
	{/if}

	{#if loading && bookings.length === 0}
		<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
			<LoaderCircle size={16} class="animate-spin" /> Loading your bookings…
		</p>
	{:else if !errorText && bookings.length === 0}
		<div
			class="rounded-[2.5rem] p-16 text-center backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 space-y-4"
		>
			<div class="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
				<Sparkles size={26} />
			</div>
			<h2 class="text-xl font-extrabold">{view === 'upcoming' ? 'No upcoming bookings' : 'No past bookings yet'}</h2>
			<p class="text-sm text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
				Explore our verified electricians, plumbers, cleaners, and AC technicians in Kozhikode.
			</p>
			<a
				href="/services"
				class="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold hover:scale-105 transition-transform"
			>
				Browse Services <ArrowRight size={15} />
			</a>
		</div>
	{:else}
		<div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
			{#each bookings as b (b.code)}
				<article
					in:fade={{ duration: 200 }}
					data-booking={b.code}
					class="rounded-[2rem] p-6 sm:p-7 backdrop-blur-2xl bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10 shadow-sm flex flex-col justify-between gap-6"
				>
					<div class="space-y-4">
						<!-- Code & status -->
						<div class="flex items-center justify-between gap-2">
							<span class="text-xs font-extrabold tracking-wider text-neutral-400 uppercase">
								<a href="/history/{b.code}" class="hover:text-black dark:hover:text-white">{b.code}</a> • Booked {new Date(b.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
							</span>
							<span class="px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 {BADGE[b.status]}">
								{#if b.status === 'completed'}
									<CheckCircle2 size={13} />
								{:else if b.status === 'cancelled'}
									<XCircle size={13} />
								{:else if b.status === 'searching'}
									<Hourglass size={13} />
								{:else if b.status === 'in_progress'}
									<Wrench size={13} />
								{/if}
								{statusLabel(b)}
							</span>
						</div>

						<!-- Service & provider -->
						<div class="flex items-start justify-between gap-4">
							<div>
								<a href="/history/{b.code}" class="text-xl font-extrabold tracking-tight hover:text-amber-600 dark:hover:text-amber-400">
									{b.service.name}
								</a>
								<p class="text-sm font-semibold text-neutral-600 dark:text-neutral-300 mt-0.5">
									{b.provider.name}
									{#if b.assignedMember}
										<span class="text-neutral-400">•</span>
										<span class="inline-flex items-center gap-1"><UserCheck size={13} /> {b.assignedMember}</span>
									{/if}
								</p>
							</div>
							<div class="text-right shrink-0">
								<span class="text-2xl font-black">{formatPrice(b.price.total)}</span>
								<span class="text-[11px] font-bold text-neutral-500 flex items-center justify-end gap-1 mt-0.5">
									{#if b.paymentMethod === 'pay_now'}
										<CreditCard size={12} class="text-emerald-500" />
									{:else}
										<Banknote size={12} class="text-amber-500" />
									{/if}
									{paymentLabel(b)}
								</span>
							</div>
						</div>

						<!-- When & where -->
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-xs font-semibold">
							<div class="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
								<Calendar size={14} class="text-amber-500 shrink-0" /> {formatDate(b.scheduledDate)}
							</div>
							<div class="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
								<Clock size={14} class="text-blue-500 shrink-0" /> {b.timeSlot.label}
							</div>
							<div class="sm:col-span-2 flex items-start gap-2 text-neutral-700 dark:text-neutral-300">
								<MapPin size={14} class="text-emerald-500 shrink-0 mt-0.5" />
								<span>{b.address.text}</span>
							</div>
						</div>

						<!-- What happens next -->
						{#if b.pendingReschedule}
							<p class="px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-xs font-semibold text-blue-800 dark:text-blue-300">
								New time asked for: <strong>{formatDate(b.pendingReschedule.toDate)}, {b.pendingReschedule.toSlot}</strong>.
								Waiting for {b.provider.name} to accept.
							</p>
						{/if}
						{#if b.status === 'searching' && b.respondBy}
							<p class="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-800 dark:text-amber-300">
								Waiting for {b.provider.name} to accept. If they don’t by
								<strong>{formatTime(b.respondBy)}</strong>, the booking is cancelled automatically.
							</p>
						{:else if b.status === 'cancelled' && (b.cancelCode === 'declined' || b.cancelCode === 'no_response')}
							<p class="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs font-semibold text-red-700 dark:text-red-300">
								{b.cancelCode === 'declined'
									? `${b.provider.name} couldn't take this booking${b.cancelReason ? ` (“${b.cancelReason}”)` : ''}.`
									: `${b.provider.name} didn't respond in time, so the booking was cancelled.`}
								Nothing was charged — you can book another professional.
								<a href="/history/{b.code}" class="font-extrabold underline">See other providers</a>
							</p>
						{:else if b.status === 'cancelled' && b.lateCancellation}
							<p class="text-xs font-semibold text-neutral-500">Cancelled inside the free-cancellation window (late cancellation).</p>
						{/if}

						{#if b.startOtp}
							<div class="flex items-center justify-between px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06]">
								<span class="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
									<KeyRound size={15} /> Start code — tell the professional when they arrive
								</span>
								<span class="text-lg font-black tracking-[0.2em]">{b.startOtp}</span>
							</div>
						{/if}

						<!-- Cancel: are you sure? -->
						{#if cancelling === b.code}
							<div class="p-4 rounded-2xl border border-red-500/30 bg-red-500/5 space-y-3">
								<p class="text-sm font-bold">Cancel this booking?</p>
								{#if isLate(b)}
									<p class="text-xs font-semibold text-red-700 dark:text-red-300">
										The free-cancellation time has passed, so this will be recorded as a late cancellation.
									</p>
								{/if}
								<input
									type="text"
									bind:value={cancelReason}
									maxlength="300"
									placeholder="Reason (optional)"
									aria-label="Reason for cancelling"
									class="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
								/>
								{#if cancelError}
									<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{cancelError}</p>
								{/if}
								<div class="flex gap-2">
									<button
										onclick={() => confirmCancel(b)}
										disabled={cancelBusy}
										class="px-4 py-2 rounded-full text-xs font-extrabold bg-red-600 text-white disabled:opacity-50 cursor-pointer"
									>
										{cancelBusy ? 'Cancelling…' : 'Yes, cancel booking'}
									</button>
									<button
										onclick={() => (cancelling = null)}
										disabled={cancelBusy}
										class="px-4 py-2 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 cursor-pointer"
									>
										Keep booking
									</button>
								</div>
							</div>
						{/if}
					</div>

					<!-- Actions -->
					<div class="flex items-center justify-between gap-3 pt-4 border-t border-black/5 dark:border-white/10">
						{#if b.canCancel && cancelling !== b.code}
							<button
								onclick={() => askCancel(b.code)}
								class="px-4 py-2.5 rounded-full text-xs font-bold text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors cursor-pointer"
							>
								Cancel Booking
							</button>
						{:else}
							<span></span>
						{/if}

						<div class="flex items-center gap-2 flex-wrap justify-end">
						{#if b.status === 'completed' && b.canReview && !b.review}
							<a
								href="/history/{b.code}"
								class="px-4 py-2.5 rounded-full text-xs font-extrabold bg-amber-400 text-black flex items-center gap-1.5 hover:scale-105 transition-all"
							>
								<Star size={13} strokeWidth={2.5} /> Rate this service
							</a>
						{/if}
						<a
							href="/history/{b.code}"
							class="px-4 py-2.5 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-1"
						>
							{b.canReschedule ? 'Details & change time' : providerMissed(b) ? 'Other providers' : 'Details'}
							<ChevronRight size={13} />
						</a>
						{#if b.status === 'completed' || b.status === 'cancelled'}
							<a
								href="/services/{b.service.id}"
								class="px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-all"
							>
								<RotateCcw size={13} strokeWidth={2.5} /> Book Again
							</a>
						{/if}
						</div>
					</div>
				</article>
			{/each}
		</div>

		{#if bookings.length < total}
			<div class="flex justify-center">
				<button
					onclick={loadMore}
					disabled={loadingMore}
					class="px-8 py-3.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-sm font-extrabold hover:bg-black/10 dark:hover:bg-white/15 disabled:opacity-50 cursor-pointer"
				>
					{loadingMore ? 'Loading…' : `Show more (${total - bookings.length})`}
				</button>
			</div>
		{/if}
	{/if}
</div>

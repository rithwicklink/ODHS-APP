<!-- src/routes/(app)/history/[code]/+page.svelte: one booking, its timeline and actions. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import {
		ArrowLeft,
		Calendar,
		Clock,
		MapPin,
		KeyRound,
		Phone,
		FileText,
		Receipt,
		RotateCcw,
		CalendarClock,
		LoaderCircle,
		Star,
		UserCheck,
		CircleDot
	} from 'lucide-svelte';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import { formatPrice, type ServiceItem } from '#lib/api/catalogue.ts';
	import {
		cancelBooking,
		formatDate,
		formatDateTime,
		formatTime,
		getAlternatives,
		getBooking,
		paymentLabel,
		providerMissed,
		statusLabel,
		telLink,
		type Alternatives,
		type BookingDetail
	} from '#lib/api/bookings.ts';
	import { bookingTimeline } from '#lib/booking-timeline.ts';
	import { booking as bookingStore } from '#lib/state/booking.svelte.ts';
	import RescheduleDialog from '#lib/components/RescheduleDialog.svelte';
	import ReviewBox from '#lib/components/ReviewBox.svelte';

	const REFRESH_MS = 20_000;
	const code = page.params.code ?? '';

	let b = $state<BookingDetail | null>(null);
	let errorText = $state('');
	let notFound = $state(false);
	let rescheduling = $state(false);
	let notice = $state('');

	let cancelling = $state(false);
	let cancelReason = $state('');
	let cancelBusy = $state(false);
	let cancelError = $state('');

	let alternatives = $state<Alternatives | null>(null);
	let alternativesError = $state('');

	async function load() {
		try {
			b = await getBooking(code);
			errorText = '';
		} catch (e) {
			notFound = e instanceof ApiError && e.status === 404;
			if (!b) errorText = errorMessage(e);
		}
	}

	onMount(() => {
		load();
		const timer = setInterval(() => {
			if (!document.hidden && !rescheduling && !cancelling) load();
		}, REFRESH_MS);
		return () => clearInterval(timer);
	});

	// Other providers once this one couldn't take the booking.
	let alternativesFor = '';
	$effect(() => {
		if (!b || !providerMissed(b) || alternativesFor === b.code) return;
		alternativesFor = b.code;
		getAlternatives(b.code)
			.then((a) => (alternatives = a))
			.catch((e) => (alternativesError = errorMessage(e)));
	});

	function bookInstead(service: ServiceItem) {
		if (!b || !alternatives) return;
		if (!b.address.id) {
			goto(`/slot-select?service=${service.id}`);
			return;
		}
		bookingStore.draft = {
			service,
			date: new Date(`${alternatives.date}T12:00:00`).toLocaleDateString('en-IN', {
				month: 'short',
				day: 'numeric',
				year: 'numeric'
			}),
			dateIso: alternatives.date,
			timeSlot: alternatives.timeSlot.label,
			timeSlotId: alternatives.timeSlot.id,
			addressId: b.address.id,
			addressText: b.address.text,
			notes: b.notes,
			paymentMethod: b.paymentMethod
		};
		goto('/confirm');
	}

	async function confirmCancel() {
		if (!b) return;
		cancelBusy = true;
		cancelError = '';
		try {
			b = await cancelBooking(b.code, cancelReason.trim() || undefined);
			cancelling = false;
			bookingStore.refreshUpcoming();
		} catch (e) {
			cancelError = errorMessage(e);
		} finally {
			cancelBusy = false;
		}
	}

	function rescheduled(updated: BookingDetail) {
		b = updated;
		rescheduling = false;
		notice =
			updated.status === 'searching'
				? `Time changed to ${formatDate(updated.scheduledDate)}, ${updated.timeSlot.label}.`
				: `Request sent. ${updated.provider.name} needs to accept the new time.`;
	}

	const isLate = $derived(
		!!b && b.status === 'accepted' && !!b.freeCancellationUntil && Date.now() > Date.parse(b.freeCancellationUntil)
	);
	const lastChange = $derived(b?.reschedules.at(-1) ?? null);
	const timeline = $derived(b ? bookingTimeline(b) : []);

	const BADGE: Record<BookingDetail['status'], string> = {
		searching: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
		accepted: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
		in_progress: 'bg-purple-500/15 text-purple-700 dark:text-purple-400',
		completed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
		cancelled: 'bg-red-500/15 text-red-600 dark:text-red-400'
	};
	const DOT = {
		neutral: 'bg-neutral-400',
		good: 'bg-emerald-500',
		bad: 'bg-red-500',
		warn: 'bg-amber-500'
	};
	const card = 'rounded-[2rem] p-6 sm:p-7 bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10';
</script>

<div class="w-full max-w-6xl mx-auto space-y-6">
	<a href="/history" class="inline-flex items-center gap-2 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white">
		<ArrowLeft size={16} /> My Bookings
	</a>

	{#if !b}
		{#if errorText}
			<div class="{card} text-center space-y-3">
				<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">
					{notFound ? "We couldn't find this booking." : errorText}
				</p>
				<a href="/history" class="text-sm font-bold underline">Back to My Bookings</a>
			</div>
		{:else}
			<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
				<LoaderCircle size={16} class="animate-spin" /> Loading booking…
			</p>
		{/if}
	{:else}
		<!-- Header -->
		<section class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
			<div>
				<p class="text-xs font-extrabold tracking-wider text-neutral-400 uppercase">
					{b.code} • Booked {formatDateTime(b.createdAt)}
				</p>
				<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">{b.service.name}</h1>
				<p class="text-sm font-semibold text-neutral-600 dark:text-neutral-300 mt-1">
					{b.provider.name} · {b.service.category}
					{#if b.assignedMember}
						· <span class="inline-flex items-center gap-1"><UserCheck size={13} /> {b.assignedMember}</span>
					{/if}
				</p>
			</div>
			<span class="self-start sm:self-auto px-4 py-1.5 rounded-full text-sm font-extrabold {BADGE[b.status]}" data-testid="status">
				{statusLabel(b)}
			</span>
		</section>

		{#if notice}
			<p role="status" class="px-5 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
				{notice}
			</p>
		{/if}

		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
			<div class="lg:col-span-7 space-y-6">
				<!-- What's happening now -->
				{#if b.status === 'searching' && b.respondBy}
					<p class="px-5 py-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-sm font-semibold text-amber-800 dark:text-amber-300">
						Waiting for {b.provider.name} to accept. If they don’t by <strong>{formatTime(b.respondBy)}</strong>, the
						booking is cancelled automatically and you can choose another provider.
					</p>
				{/if}
				{#if b.pendingReschedule}
					<p class="px-5 py-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-sm font-semibold text-blue-800 dark:text-blue-300">
						You asked to move this to <strong>{formatDate(b.pendingReschedule.toDate)}, {b.pendingReschedule.toSlot}</strong>.
						Waiting for {b.provider.name} to accept{#if b.pendingReschedule.respondBy}&nbsp;(until {formatTime(b.pendingReschedule.respondBy)}){/if}.
						Until then, the booking stays at the time below.
					</p>
				{:else if lastChange && (lastChange.status === 'declined' || lastChange.status === 'expired') && b.status === 'accepted'}
					<p class="px-5 py-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-sm font-semibold text-amber-800 dark:text-amber-300">
						{lastChange.status === 'declined'
							? `${b.provider.name} couldn't move to ${formatDate(lastChange.toDate)}, ${lastChange.toSlot}${lastChange.reason ? ` (“${lastChange.reason}”)` : ''}.`
							: `${b.provider.name} didn't answer your time change in time.`}
						Your booking stays at the original time.
					</p>
				{/if}
				{#if providerMissed(b)}
					<p class="px-5 py-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-700 dark:text-red-300">
						{b.cancelCode === 'declined'
							? `${b.provider.name} couldn't take this booking${b.cancelReason ? ` (“${b.cancelReason}”)` : ''}.`
							: `${b.provider.name} didn't respond in time, so the booking was cancelled.`}
						Nothing was charged.
					</p>
				{:else if b.status === 'cancelled'}
					<p class="px-5 py-4 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] text-sm font-semibold text-neutral-600 dark:text-neutral-300">
						Cancelled {b.cancelledAt ? formatDateTime(b.cancelledAt) : ''}{b.cancelReason ? ` — “${b.cancelReason}”` : ''}.
						{#if b.lateCancellation}This was a late cancellation (inside the free-cancellation window).{/if}
					</p>
				{/if}

				<!-- Start code -->
				{#if b.startOtp}
					<div class="flex items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-black text-white dark:bg-white dark:text-black">
						<span class="text-sm font-bold flex items-center gap-2"><KeyRound size={17} /> Start code — tell the professional when they arrive</span>
						<span class="text-2xl font-black tracking-[0.25em]" data-testid="start-code">{b.startOtp}</span>
					</div>
				{/if}

				<!-- Contact the provider -->
				{#if b.provider.phone}
					<section class="{card} space-y-3" aria-label="Contact the provider">
						<h2 class="text-lg font-extrabold">Contact</h2>
						<div class="flex flex-col sm:flex-row gap-3">
							<a
								href={telLink(b.provider.phone)}
								class="flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/15"
							>
								<span>
									<span class="block text-sm font-extrabold">{b.provider.name}</span>
									<span class="block text-xs font-semibold text-neutral-500">{b.provider.phone}</span>
								</span>
								<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
									<Phone size={13} /> Call
								</span>
							</a>
							{#if b.assignedMember && b.provider.memberPhone}
								<a
									href={telLink(b.provider.memberPhone)}
									class="flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/15"
								>
									<span>
										<span class="block text-sm font-extrabold">{b.assignedMember}</span>
										<span class="block text-xs font-semibold text-neutral-500">{b.provider.memberPhone}</span>
									</span>
									<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
										<Phone size={13} /> Call
									</span>
								</a>
							{/if}
						</div>
					</section>
				{/if}

				<!-- When & where -->
				<section class="{card} space-y-3 text-sm font-semibold">
					<h2 class="text-lg font-extrabold">Visit details</h2>
					<p class="flex items-center gap-2.5"><Calendar size={16} class="text-amber-500 shrink-0" /> {formatDate(b.scheduledDate)}</p>
					<p class="flex items-center gap-2.5"><Clock size={16} class="text-blue-500 shrink-0" /> {b.timeSlot.label}</p>
					<p class="flex items-start gap-2.5"><MapPin size={16} class="text-emerald-500 shrink-0 mt-0.5" /> {b.address.text}</p>
					{#if b.notes}
						<p class="flex items-start gap-2.5"><FileText size={16} class="text-neutral-400 shrink-0 mt-0.5" /> {b.notes}</p>
					{/if}
				</section>

				<!-- Other providers -->
				{#if providerMissed(b)}
					<section class="{card} space-y-4" aria-labelledby="alt-title">
						<div>
							<h2 id="alt-title" class="text-lg font-extrabold">Other providers free at this time</h2>
							{#if alternatives}
								<p class="text-xs font-semibold text-neutral-500">
									{b.service.category} · {formatDate(alternatives.date)}, {alternatives.timeSlot.label} · your same address
								</p>
							{/if}
						</div>
						{#if alternativesError}
							<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{alternativesError}</p>
						{:else if !alternatives}
							<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
								<LoaderCircle size={14} class="animate-spin" /> Looking for other providers…
							</p>
						{:else if alternatives.items.length === 0}
							<p class="text-sm text-neutral-600 dark:text-neutral-300">
								{alternatives.slotOpen
									? 'No other provider is free in this slot.'
									: 'This time has already passed.'}
								<a href="/services" class="font-bold underline">See all {b.service.category} services</a> to pick another time.
							</p>
						{:else}
							<ul class="space-y-3">
								{#each alternatives.items as s (s.id)}
									<li class="flex items-center justify-between gap-3 p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04]">
										<div class="min-w-0">
											<a href="/services/{s.id}" class="font-extrabold hover:underline">{s.name}</a>
											<p class="text-xs font-semibold text-neutral-500 truncate">
												{s.providerName} · {s.location} ·
												<span class="inline-flex items-center gap-0.5"><Star size={11} class="fill-amber-400 text-amber-400" />{s.rating}</span>
												({s.reviews})
											</p>
										</div>
										<div class="flex items-center gap-3 shrink-0">
											<span class="font-black">{formatPrice(s.price)}</span>
											<button
												type="button"
												onclick={() => bookInstead(s)}
												class="px-4 py-2 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold cursor-pointer"
											>
												Book this instead
											</button>
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</section>
				{/if}

				{#if b.status === 'completed'}
					<ReviewBox booking={b} onSaved={(updated) => (b = updated)} />
				{/if}
			</div>

			<div class="lg:col-span-5 space-y-6">
				<!-- Actions -->
				<section class="{card} space-y-3">
					{#if b.canReschedule}
						<button
							type="button"
							onclick={() => ((rescheduling = true), (notice = ''))}
							class="w-full px-5 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
						>
							<CalendarClock size={16} /> Change date & time
						</button>
					{:else if (b.status === 'accepted' || b.status === 'searching') && !b.pendingReschedule}
						<p class="text-xs font-semibold text-neutral-500 text-center">
							{b.reschedulesLeft === 0
								? 'This booking has already been moved twice.'
								: "It's too close to the visit to change the time."}
						</p>
					{/if}
					{#if b.canCancel && !cancelling}
						<button
							type="button"
							onclick={() => ((cancelling = true), (cancelReason = ''), (cancelError = ''))}
							class="w-full px-5 py-3 rounded-full text-sm font-bold text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 cursor-pointer"
						>
							Cancel booking
						</button>
					{/if}
					{#if cancelling}
						<div class="p-4 rounded-2xl border border-red-500/30 bg-red-500/5 space-y-3">
							<p class="text-sm font-bold">Cancel this booking?</p>
							{#if isLate}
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
								<button type="button" onclick={confirmCancel} disabled={cancelBusy} class="px-4 py-2 rounded-full text-xs font-extrabold bg-red-600 text-white disabled:opacity-50 cursor-pointer">
									{cancelBusy ? 'Cancelling…' : 'Yes, cancel booking'}
								</button>
								<button type="button" onclick={() => (cancelling = false)} disabled={cancelBusy} class="px-4 py-2 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 cursor-pointer">
									Keep booking
								</button>
							</div>
						</div>
					{/if}
					{#if b.status === 'completed'}
						<a
							href="/history/{b.code}/receipt"
							class="w-full px-5 py-3 rounded-full bg-black/5 dark:bg-white/10 text-sm font-bold flex items-center justify-center gap-2"
						>
							<Receipt size={16} /> Receipt
						</a>
					{/if}
					{#if b.status === 'completed' || b.status === 'cancelled'}
						<a
							href="/services/{b.service.id}"
							class="w-full px-5 py-3 rounded-full bg-black/5 dark:bg-white/10 text-sm font-bold flex items-center justify-center gap-2"
						>
							<RotateCcw size={15} /> Book again
						</a>
					{/if}
					{#if b.freeCancellationUntil && b.status === 'accepted'}
						<p class="text-[11px] font-semibold text-neutral-500 text-center">
							Free cancellation and time changes until {formatDateTime(b.freeCancellationUntil)}.
						</p>
					{/if}
				</section>

				<!-- Price -->
				<section class="{card} space-y-3 text-sm font-semibold">
					<h2 class="text-lg font-extrabold">Price</h2>
					<div class="flex justify-between"><span class="text-neutral-500">Service</span><span>{formatPrice(b.price.amount)}</span></div>
					<div class="flex justify-between"><span class="text-neutral-500">Visiting fee</span><span>{formatPrice(b.price.visitingFee)}</span></div>
					<div class="flex justify-between"><span class="text-neutral-500">Platform fee</span><span>{formatPrice(b.price.platformFee)}</span></div>
					<div class="flex justify-between pt-3 border-t border-black/5 dark:border-white/10 text-base font-extrabold">
						<span>Total</span><span>{formatPrice(b.price.total)}</span>
					</div>
					<p class="text-xs text-neutral-500">{b.paymentMethod === 'pay_now' ? 'Pay now' : 'Pay after service'} · {paymentLabel(b)}</p>
				</section>

				<!-- Timeline -->
				<section class="{card} space-y-4" aria-labelledby="timeline-title">
					<h2 id="timeline-title" class="text-lg font-extrabold">Timeline</h2>
					<ol class="space-y-4">
						{#each timeline as item, i (i)}
							<li class="flex gap-3">
								<span class="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 {DOT[item.tone]}"></span>
								<div class="min-w-0">
									<p class="text-sm font-bold">{item.title}</p>
									{#if item.detail}<p class="text-xs text-neutral-600 dark:text-neutral-300">{item.detail}</p>{/if}
									<p class="text-[11px] font-semibold text-neutral-400">{formatDateTime(item.at)}</p>
								</div>
							</li>
						{/each}
						{#if b.status === 'searching' || b.status === 'accepted' || b.status === 'in_progress'}
							<li class="flex gap-3 text-neutral-400">
								<CircleDot size={12} class="mt-1.5 shrink-0" />
								<p class="text-sm font-semibold">
									{b.status === 'searching' ? 'Waiting for the provider' : b.status === 'accepted' ? 'Visit on ' + formatDate(b.scheduledDate) : 'Job in progress'}
								</p>
							</li>
						{/if}
					</ol>
				</section>
			</div>
		</div>
	{/if}
</div>

{#if rescheduling && b}
	<RescheduleDialog booking={b} onDone={rescheduled} onClose={() => (rescheduling = false)} />
{/if}

<!-- Change a booking's date and time slot. -->
<script lang="ts">
	import { X, LoaderCircle, CalendarClock } from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { listServiceTimeSlots, type TimeSlot } from '#lib/api/catalogue.ts';
	import { formatDate, rescheduleBooking, type Booking, type BookingDetail } from '#lib/api/bookings.ts';
	import DateStrip, { nextDates } from './DateStrip.svelte';

	let {
		booking,
		onDone,
		onClose
	}: { booking: Booking; onDone: (updated: BookingDetail) => void; onClose: () => void } = $props();

	const dates = nextDates(31);
	// svelte-ignore state_referenced_locally
	let dateIso = $state(dates.some((d) => d.iso === booking.scheduledDate) ? booking.scheduledDate : dates[0].iso);
	let slots = $state<TimeSlot[]>([]);
	let loading = $state(true);
	let slotId = $state<number | null>(null);
	let busy = $state(false);
	let errorText = $state('');

	const isCurrent = (s: TimeSlot) => dateIso === booking.scheduledDate && s.id === booking.timeSlot.id;
	const pickable = (s: TimeSlot) => s.available && !s.isExpress && !isCurrent(s);

	let requestNo = 0;
	$effect(() => {
		const date = dateIso;
		const mine = ++requestNo;
		loading = true;
		errorText = '';
		listServiceTimeSlots(booking.service.id, date)
			.then((result) => {
				if (mine !== requestNo) return;
				slots = result.slots.filter((s) => !s.isExpress);
				if (!slots.some((s) => s.id === slotId && pickable(s))) slotId = null;
			})
			.catch((e) => {
				if (mine === requestNo) errorText = errorMessage(e);
			})
			.finally(() => {
				if (mine === requestNo) loading = false;
			});
	});

	const chosen = $derived(slots.find((s) => s.id === slotId && pickable(s)) ?? null);

	async function save() {
		if (!chosen) return;
		busy = true;
		errorText = '';
		try {
			onDone(await rescheduleBooking(booking.code, dateIso, chosen.id));
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	function reasonText(s: TimeSlot): string {
		if (isCurrent(s)) return 'Current time';
		if (s.reason === 'full') return 'Full';
		if (s.reason === 'past') return 'Passed';
		if (s.reason === 'no_same_day') return 'Not today';
		return 'Unavailable';
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && !busy) onClose();
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-6">
	<button type="button" aria-label="Close" class="absolute inset-0 bg-black/40 backdrop-blur-sm" onclick={() => !busy && onClose()}></button>
	<div
		role="dialog"
		aria-modal="true"
		aria-labelledby="reschedule-title"
		class="relative w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] p-6 sm:p-8 bg-white dark:bg-neutral-900 border border-black/5 dark:border-white/10 shadow-2xl space-y-6"
	>
		<div class="flex items-start justify-between gap-4">
			<div>
				<h2 id="reschedule-title" class="text-xl font-extrabold flex items-center gap-2">
					<CalendarClock size={20} class="text-amber-500" /> Change date & time
				</h2>
				<p class="text-xs font-semibold text-neutral-500 mt-1">
					Now: {formatDate(booking.scheduledDate)}, {booking.timeSlot.label} ·
					{booking.reschedulesLeft} change{booking.reschedulesLeft === 1 ? '' : 's'} left
				</p>
			</div>
			<button type="button" onclick={onClose} disabled={busy} aria-label="Close" class="p-2 rounded-full bg-black/5 dark:bg-white/10 cursor-pointer">
				<X size={16} />
			</button>
		</div>

		<DateStrip {dates} bind:selected={dateIso} label="New date" />

		<div class="space-y-2">
			<p class="text-sm font-extrabold">Time slot</p>
			{#if loading && slots.length === 0}
				<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
					<LoaderCircle size={14} class="animate-spin" /> Loading time slots…
				</p>
			{:else if !slots.some(pickable)}
				<p class="text-sm font-semibold text-neutral-500">No free slots on this day. Please pick another date.</p>
			{/if}
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 transition-opacity {loading ? 'opacity-50' : ''}" role="radiogroup" aria-label="New time slot">
				{#each slots as s (s.id)}
					{@const ok = pickable(s)}
					<button
						type="button"
						role="radio"
						aria-checked={slotId === s.id && ok}
						disabled={!ok}
						onclick={() => (slotId = s.id)}
						class="px-4 py-3 rounded-2xl border text-left text-sm font-bold flex items-center justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed {slotId === s.id && ok
							? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
							: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent enabled:hover:border-neutral-300 cursor-pointer'}"
					>
						{s.label}
						{#if !ok}<span class="text-[10px] font-bold">{reasonText(s)}</span>{/if}
					</button>
				{/each}
			</div>
		</div>

		<p class="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-800 dark:text-amber-300">
			{#if booking.status === 'searching'}
				The new time applies straight away, and {booking.provider.name} gets a fresh 15 minutes to accept.
			{:else}
				{booking.provider.name} needs to accept the new time. Until they do, your booking stays at the current
				time. If they can't, nothing changes.
			{/if}
		</p>

		{#if errorText}
			<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{errorText}</p>
		{/if}

		<div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
			<button type="button" onclick={onClose} disabled={busy} class="px-5 py-3 rounded-full text-sm font-bold bg-black/5 dark:bg-white/10 cursor-pointer">
				Keep current time
			</button>
			<button
				type="button"
				onclick={save}
				disabled={!chosen || busy}
				class="px-6 py-3 rounded-full text-sm font-extrabold bg-black dark:bg-white text-white dark:text-black disabled:opacity-40 cursor-pointer"
			>
				{busy ? 'Saving…' : booking.status === 'searching' ? 'Change time' : 'Ask provider'}
			</button>
		</div>
	</div>
</div>

<!-- Rate a completed booking (1-5 stars and an optional comment); editable for 30 days. -->
<script lang="ts">
	import { Star, LoaderCircle } from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { formatDate, reviewBooking, type Booking, type BookingDetail } from '#lib/api/bookings.ts';

	let { booking, onSaved }: { booking: Booking; onSaved: (updated: BookingDetail) => void } = $props();

	// svelte-ignore state_referenced_locally
	let editing = $state(!booking.review && booking.canReview);
	// svelte-ignore state_referenced_locally
	let rating = $state(booking.review?.rating ?? 0);
	// svelte-ignore state_referenced_locally
	let comment = $state(booking.review?.comment ?? '');
	let hover = $state(0);
	let busy = $state(false);
	let errorText = $state('');
	let saved = $state(false);

	const WORDS = ['', 'Poor', 'Below average', 'Okay', 'Good', 'Excellent'];
	const shown = $derived(hover || rating);

	async function save() {
		if (!rating) return;
		busy = true;
		errorText = '';
		try {
			onSaved(await reviewBooking(booking.code, rating, comment.trim()));
			editing = false;
			saved = true;
		} catch (e) {
			errorText = errorMessage(e);
		} finally {
			busy = false;
		}
	}

	const day = (iso: string) => formatDate(iso.slice(0, 10));
</script>

<section aria-labelledby="review-title" class="rounded-[2rem] p-6 sm:p-7 bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10 space-y-4">
	<h2 id="review-title" class="text-lg font-extrabold">
		{booking.review ? 'Your review' : 'Rate this service'}
	</h2>

	{#if editing}
		<div class="flex items-center gap-1" role="radiogroup" aria-label="Rating">
			{#each [1, 2, 3, 4, 5] as n (n)}
				<button
					type="button"
					role="radio"
					aria-checked={rating === n}
					aria-label="{n} star{n === 1 ? '' : 's'}"
					onclick={() => (rating = n)}
					onmouseenter={() => (hover = n)}
					onmouseleave={() => (hover = 0)}
					class="p-1 cursor-pointer"
				>
					<Star size={30} class={n <= shown ? 'fill-amber-400 text-amber-400' : 'text-neutral-300 dark:text-neutral-600'} />
				</button>
			{/each}
			<span class="ml-2 text-sm font-bold text-neutral-500">{WORDS[shown]}</span>
		</div>
		<textarea
			bind:value={comment}
			rows="3"
			maxlength="1000"
			aria-label="Your comments"
			placeholder="What went well? What could be better? (optional)"
			class="w-full px-4 py-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
		></textarea>
		<div class="flex items-center justify-between gap-3">
			<span class="text-[11px] font-semibold text-neutral-400">{comment.length}/1000</span>
			<div class="flex gap-2">
				{#if booking.review}
					<button type="button" onclick={() => (editing = false)} class="px-4 py-2.5 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 cursor-pointer">
						Cancel
					</button>
				{/if}
				<button
					type="button"
					onclick={save}
					disabled={!rating || busy}
					class="px-5 py-2.5 rounded-full text-xs font-extrabold bg-black dark:bg-white text-white dark:text-black disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5"
				>
					{#if busy}<LoaderCircle size={13} class="animate-spin" />{/if}
					{booking.review ? 'Update review' : 'Submit review'}
				</button>
			</div>
		</div>
		{#if errorText}
			<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{errorText}</p>
		{/if}
	{:else if booking.review}
		<div class="flex items-center gap-1" aria-label="{booking.review.rating} out of 5 stars">
			{#each [1, 2, 3, 4, 5] as n (n)}
				<Star size={20} class={n <= booking.review.rating ? 'fill-amber-400 text-amber-400' : 'text-neutral-300 dark:text-neutral-600'} />
			{/each}
		</div>
		{#if booking.review.comment}
			<p class="text-sm text-neutral-700 dark:text-neutral-300">“{booking.review.comment}”</p>
		{/if}
		{#if saved}
			<p role="status" class="text-xs font-bold text-emerald-600 dark:text-emerald-400">Thanks! Your review is on the service page.</p>
		{/if}
		{#if booking.canReview}
			<div class="flex items-center justify-between gap-3">
				<span class="text-[11px] font-semibold text-neutral-500">You can edit it until {day(booking.review.editableUntil)}.</span>
				<button type="button" onclick={() => ((editing = true), (saved = false))} class="px-4 py-2 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 cursor-pointer">
					Edit review
				</button>
			</div>
		{:else}
			<p class="text-[11px] font-semibold text-neutral-500">Reviews can be changed for 30 days after the job.</p>
		{/if}
	{:else}
		<p class="text-sm text-neutral-500">Reviews can be added for 30 days after the job.</p>
	{/if}
</section>

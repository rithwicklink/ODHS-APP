<!-- src/routes/(app)/history/[code]/receipt/+page.svelte: a printable receipt for a completed booking. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { ArrowLeft, Printer, LoaderCircle } from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { formatPrice } from '#lib/api/catalogue.ts';
	import { formatDate, formatDateTime, getBooking, paymentLabel, type BookingDetail } from '#lib/api/bookings.ts';
	import { session } from '#lib/state/session.svelte.ts';

	const code = page.params.code ?? '';
	let b = $state<BookingDetail | null>(null);
	let errorText = $state('');

	onMount(async () => {
		try {
			b = await getBooking(code);
		} catch (e) {
			errorText = errorMessage(e);
		}
	});

	const row = 'flex justify-between gap-6 py-2';
</script>

<svelte:head><title>Receipt {code} · Need</title></svelte:head>

<div class="w-full max-w-2xl mx-auto space-y-5">
	<div class="flex items-center justify-between print:hidden">
		<a href="/history/{code}" class="inline-flex items-center gap-2 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white">
			<ArrowLeft size={16} /> Back to booking
		</a>
		{#if b?.status === 'completed'}
			<button
				type="button"
				onclick={() => window.print()}
				class="px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
			>
				<Printer size={16} /> Print / Save as PDF
			</button>
		{/if}
	</div>

	{#if errorText}
		<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{errorText}</p>
	{:else if !b}
		<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
			<LoaderCircle size={16} class="animate-spin" /> Loading receipt…
		</p>
	{:else if b.status !== 'completed'}
		<p class="text-sm font-semibold text-neutral-600 dark:text-neutral-300">
			A receipt is available once the job is completed.
		</p>
	{:else}
		<article
			class="receipt rounded-3xl p-8 sm:p-10 bg-white text-neutral-900 border border-black/10 shadow-sm print:shadow-none print:border-0 print:rounded-none print:p-0 space-y-7"
			aria-label="Receipt"
		>
			<header class="flex items-start justify-between gap-6">
				<div>
					<p class="text-2xl font-black tracking-tight">Need<span class="text-amber-500">.</span></p>
					<p class="text-xs text-neutral-500">Home services · Kozhikode</p>
				</div>
				<div class="text-right">
					<h1 class="text-xl font-extrabold">Receipt</h1>
					<p class="text-sm font-semibold">No. R-{b.code}</p>
					<p class="text-xs text-neutral-500">Issued {b.completedAt ? formatDateTime(b.completedAt) : ''}</p>
				</div>
			</header>

			<section class="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
				<div>
					<p class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Billed to</p>
					<p class="font-bold">{session.user?.fullName ?? 'Customer'}</p>
					<p class="text-neutral-600">{b.contactPhone}</p>
					<p class="text-neutral-600">{b.address.text}</p>
				</div>
				<div>
					<p class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400">Service by</p>
					<p class="font-bold">{b.provider.name}</p>
					{#if b.assignedMember}<p class="text-neutral-600">Professional: {b.assignedMember}</p>{/if}
					<p class="text-neutral-600">Booking {b.code}</p>
					<p class="text-neutral-600">Visit: {formatDate(b.scheduledDate)}, {b.timeSlot.label}</p>
				</div>
			</section>

			<section class="text-sm border-y border-black/10 divide-y divide-black/5">
				<div class="{row} font-bold"><span>{b.service.name} <span class="font-normal text-neutral-500">({b.service.category})</span></span><span>{formatPrice(b.price.amount)}</span></div>
				<div class={row}><span>Visiting fee</span><span>{formatPrice(b.price.visitingFee)}</span></div>
				<div class={row}><span>Platform fee</span><span>{formatPrice(b.price.platformFee)}</span></div>
				<div class="{row} text-base font-black"><span>Total</span><span>{formatPrice(b.price.total)}</span></div>
			</section>

			<section class="text-sm space-y-1">
				<p><span class="text-neutral-500">Payment method:</span> {b.paymentMethod === 'pay_now' ? 'Pay now (online)' : 'Pay after service'}</p>
				<p><span class="text-neutral-500">Payment status:</span> {paymentLabel(b)}</p>
			</section>

			<footer class="text-[11px] text-neutral-500 pt-4 border-t border-black/10">
				This is not a tax invoice. GST billing is not set up yet. For help with this booking, quote {b.code}.
			</footer>
		</article>
	{/if}
</div>

<style>
	@media print {
		:global(body) {
			background: white !important;
		}
		.receipt {
			color: black;
		}
	}
</style>

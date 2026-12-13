<!-- src/routes/(app)/confirm/+page.svelte -->
<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import {
		ArrowLeft,
		Calendar,
		Clock,
		MapPin,
		CreditCard,
		Banknote,
		CheckCircle2,
		ShieldCheck,
		FileText,
		ArrowRight,
		KeyRound,
		Hourglass
	} from 'lucide-svelte';
	import { goto } from '$app/navigation';
	import { ApiError, errorMessage } from '#lib/api/client.ts';
	import { cancellationText, formatPrice, totalPrice } from '#lib/api/catalogue.ts';
	import {
		createBooking,
		formatDate,
		formatTime,
		paymentLabel,
		type BookingDetail,
		type PaymentMethod
	} from '#lib/api/bookings.ts';
	import { booking } from '#lib/state/booking.svelte.ts';

	let confirmedOrder = $state<BookingDetail | null>(null);

	// Nothing to confirm without a chosen service, slot and address (e.g. opening /confirm directly).
	const service = $derived(booking.draft.service);
	$effect(() => {
		if (confirmedOrder) return;
		const d = booking.draft;
		if (!d.service || !d.timeSlotId || !d.addressId || !d.dateIso) {
			goto(d.service ? `/slot-select?service=${d.service.id}` : '/services', { replaceState: true });
		}
	});
	let paymentMethod = $state<PaymentMethod>(booking.draft.paymentMethod || 'pay_after');
	let isProcessing = $state(false);
	let errorText = $state('');
	/** The slot was taken or closed meanwhile: offer to pick another. */
	let slotGone = $state(false);

	async function handleConfirmBooking() {
		const d = booking.draft;
		if (!d.service || !d.timeSlotId || !d.addressId) return;
		isProcessing = true;
		errorText = '';
		slotGone = false;
		try {
			confirmedOrder = await createBooking({
				serviceId: d.service.id,
				date: d.dateIso,
				timeSlotId: d.timeSlotId,
				addressId: d.addressId,
				notes: d.notes,
				paymentMethod
			});
			booking.reset();
			booking.refreshUpcoming();
		} catch (e) {
			errorText = errorMessage(e);
			slotGone = e instanceof ApiError && e.code === 'slot_unavailable';
		} finally {
			isProcessing = false;
		}
	}
</script>

<div class="w-full max-w-5xl mx-auto space-y-8">
	{#if confirmedOrder}
		<!-- INSTANT BOOKING SUCCESS STATE -->
		<div
			in:scale={{ duration: 350, start: 0.96 }}
			class="rounded-[2.5rem] p-8 sm:p-12 backdrop-blur-3xl bg-white/85 dark:bg-neutral-900/70 border border-white/60 dark:border-white/10 shadow-2xl text-center space-y-8"
		>
			<div class="w-20 h-20 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
				<CheckCircle2 size={44} strokeWidth={2.2} />
			</div>

			<div class="space-y-2">
				<span class="px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
					Booking sent • {confirmedOrder.code}
				</span>
				<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">
					Request sent!
				</h1>
				<p class="text-sm text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
					<strong>{confirmedOrder.provider.name}</strong> has received your booking.
					{#if confirmedOrder.respondBy}
						They’ll accept it by <strong>{formatTime(confirmedOrder.respondBy)}</strong>; if they don’t, it’s cancelled automatically and you can book someone else.
					{/if}
				</p>
				<p class="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
					<Hourglass size={14} /> Waiting for the provider to accept
				</p>
			</div>

			<!-- 4-Digit Service Start OTP -->
			<div class="max-w-sm mx-auto p-5 rounded-3xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
				<div class="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
					<KeyRound size={14} /> Service Start OTP
				</div>
				<div class="text-4xl font-black tracking-[0.35em] pl-3">
					{confirmedOrder.startOtp}
				</div>
				<p class="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
					Share this code with the professional when they arrive
				</p>
			</div>

			<!-- Quick Receipt Details -->
			<div class="max-w-lg mx-auto rounded-3xl p-5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/5 dark:border-white/10 text-left space-y-2.5 text-xs font-semibold">
				<div class="flex justify-between">
					<span class="text-neutral-500">Service</span>
					<span class="font-bold text-neutral-900 dark:text-white text-right">{confirmedOrder.service.name}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-neutral-500">Schedule</span>
					<span class="font-bold text-neutral-900 dark:text-white text-right">
						{formatDate(confirmedOrder.scheduledDate)} • {confirmedOrder.timeSlot.label}
					</span>
				</div>
				<div class="flex justify-between">
					<span class="text-neutral-500 shrink-0 pr-3">Address</span>
					<span class="font-bold text-neutral-900 dark:text-white text-right">{confirmedOrder.address.text}</span>
				</div>
				<div class="flex justify-between pt-2 border-t border-black/5 dark:border-white/10">
					<span class="text-neutral-500">{paymentLabel(confirmedOrder)}</span>
					<span class="text-base font-black text-neutral-900 dark:text-white">{formatPrice(confirmedOrder.price.total)}</span>
				</div>
			</div>

			<div class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
				<a
					href="/history"
					class="w-full sm:w-auto px-8 py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 transition-all shadow-lg"
				>
					View My Bookings <ArrowRight size={17} />
				</a>
				<a
					href="/dashboard"
					class="w-full sm:w-auto px-8 py-4 rounded-2xl bg-black/5 dark:bg-white/5 font-bold text-sm hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
				>
					Back to Home
				</a>
			</div>
		</div>
	{:else if service}
		<!-- REVIEW & PAYMENT SELECTION STATE -->
		<div in:fade={{ duration: 200 }} class="space-y-8">
			<div class="space-y-3">
				<a
					href="/slot-select?service={service.id}"
					class="inline-flex items-center gap-2 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
				>
					<ArrowLeft size={16} /> Edit Time Slot
				</a>
				<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">
					Review & <span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600">Confirm</span>
				</h1>
				<p class="text-sm text-neutral-500 dark:text-neutral-400">
					Double-check your booking details and choose how you’d like to pay.
				</p>
			</div>

			<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
				<!-- Left: Booking Details & Payment Method (7 cols) -->
				<div class="lg:col-span-7 space-y-6">
					<!-- Booking Details Card -->
					<section class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5">
						<h2 class="font-extrabold text-lg">Booking Details</h2>

						<div class="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] space-y-1">
							<span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
								{service.category} • {service.providerType}
							</span>
							<h3 class="text-lg font-extrabold">{service.name}</h3>
							<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
								{service.providerName} • {service.duration}
							</p>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
							<div class="flex items-start gap-3 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
								<Calendar size={18} class="text-amber-500 shrink-0 mt-0.5" />
								<div>
									<span class="text-[11px] font-bold text-neutral-400 block">Date</span>
									<span class="font-bold">{booking.draft.date}</span>
								</div>
							</div>

							<div class="flex items-start gap-3 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
								<Clock size={18} class="text-blue-500 shrink-0 mt-0.5" />
								<div>
									<span class="text-[11px] font-bold text-neutral-400 block">Time Slot</span>
									<span class="font-bold">{booking.draft.timeSlot}</span>
								</div>
							</div>

							<div class="sm:col-span-2 flex items-start gap-3 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
								<MapPin size={18} class="text-emerald-500 shrink-0 mt-0.5" />
								<div>
									<span class="text-[11px] font-bold text-neutral-400 block">Address</span>
									<span class="font-bold">{booking.draft.addressText}</span>
								</div>
							</div>

							{#if booking.draft.notes}
								<div class="sm:col-span-2 flex items-start gap-3 p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.03] border border-black/5 dark:border-white/5">
									<FileText size={18} class="text-neutral-400 shrink-0 mt-0.5" />
									<div>
										<span class="text-[11px] font-bold text-neutral-400 block">Instructions</span>
										<span class="font-medium text-xs text-neutral-600 dark:text-neutral-300">{booking.draft.notes}</span>
									</div>
								</div>
							{/if}
						</div>
					</section>

					<!-- Payment Method Selection -->
					<section class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-4">
						<h2 class="font-extrabold text-lg">Payment Method</h2>

						<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
							<!-- Pay After Service -->
							<button
								onclick={() => (paymentMethod = 'pay_after')}
								class="p-5 rounded-2xl border text-left transition-all cursor-pointer space-y-2 {paymentMethod === 'pay_after'
									? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-lg'
									: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent hover:border-neutral-300 dark:hover:border-neutral-700'}"
							>
								<div class="flex items-center justify-between">
									<Banknote size={22} />
									<span class="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full {paymentMethod === 'pay_after' ? 'bg-amber-500 text-black' : 'bg-black/10 dark:bg-white/10'}">
										Popular
									</span>
								</div>
								<div class="font-extrabold text-base">Pay After Service</div>
								<p class="text-xs opacity-75 leading-relaxed">
									Pay via UPI or Cash directly after the job is completed to your satisfaction.
								</p>
							</button>

							<!-- Pay Now -->
							<button
								onclick={() => (paymentMethod = 'pay_now')}
								class="p-5 rounded-2xl border text-left transition-all cursor-pointer space-y-2 {paymentMethod === 'pay_now'
									? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-lg'
									: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent hover:border-neutral-300 dark:hover:border-neutral-700'}"
							>
								<div class="flex items-center justify-between">
									<CreditCard size={22} />
									<span class="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full {paymentMethod === 'pay_now' ? 'bg-emerald-500 text-black' : 'bg-black/10 dark:bg-white/10'}">
										Instant
									</span>
								</div>
								<div class="font-extrabold text-base">Pay Now</div>
								<p class="text-xs opacity-75 leading-relaxed">
									Online payment (UPI, cards) is coming soon. For now the booking is saved as unpaid and you can pay the professional.
								</p>
							</button>
						</div>
					</section>
				</div>

				<!-- Right: Price Breakdown & Instant Book CTA (5 cols) -->
				<aside class="lg:col-span-5 lg:sticky lg:top-28 rounded-[2rem] p-6 sm:p-7 backdrop-blur-3xl bg-white/85 dark:bg-neutral-900/70 border border-white/60 dark:border-white/10 shadow-xl space-y-6">
					<h2 class="font-extrabold text-lg">Price Summary</h2>

					<div class="space-y-3 text-sm font-medium pb-4 border-b border-black/5 dark:border-white/10">
						<div class="flex justify-between">
							<span class="text-neutral-500">Service Charge</span>
							<span class="font-bold">{formatPrice(service.price)}</span>
						</div>
						{#if service.policy.visitingFee > 0}
							<div class="flex justify-between">
								<span class="text-neutral-500">Visiting Fee</span>
								<span class="font-bold">{formatPrice(service.policy.visitingFee)}</span>
							</div>
						{/if}
						{#if service.policy.platformFee > 0}
							<div class="flex justify-between">
								<span class="text-neutral-500">Platform Fee</span>
								<span class="font-bold">{formatPrice(service.policy.platformFee)}</span>
							</div>
						{/if}
						{#if service.policy.visitingFee === 0 && service.policy.platformFee === 0}
							<div class="flex justify-between">
								<span class="text-neutral-500">Visiting & Platform Fee</span>
								<span class="font-bold text-emerald-500">Free</span>
							</div>
						{/if}
					</div>

					<div class="flex items-center justify-between">
						<div>
							<span class="text-xs font-bold text-neutral-400 block uppercase">Total Amount</span>
							<span class="text-3xl font-black">{formatPrice(totalPrice(service))}</span>
						</div>
						<span class="px-3 py-1 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10">
							{paymentMethod === 'pay_now' ? 'Paying Now' : 'Pay After Service'}
						</span>
					</div>

					{#if errorText}
						<div role="alert" class="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400 space-y-1">
							<p>{errorText}</p>
							{#if slotGone}
								<a href="/slot-select?service={service.id}" class="underline font-bold">Pick another time</a>
							{/if}
						</div>
					{/if}

					<button
						onclick={handleConfirmBooking}
						disabled={isProcessing}
						class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-50 transition-all shadow-lg cursor-pointer"
					>
						{#if isProcessing}
							Sending booking...
						{:else}
							{paymentMethod === 'pay_now' ? `Book Now (${formatPrice(totalPrice(service))}, unpaid)` : 'Confirm Booking'}
							<ArrowRight size={18} />
						{/if}
					</button>

					<p class="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-center gap-1.5 text-center">
						<ShieldCheck size={14} class="text-emerald-500 shrink-0" />
						{cancellationText(service.policy)}
					</p>
				</aside>
			</div>
		</div>
	{/if}
</div>
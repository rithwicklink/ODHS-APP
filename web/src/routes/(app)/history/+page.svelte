<!-- src/routes/(app)/history/+page.svelte -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { fade } from 'svelte/transition';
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
		CreditCard,
		Banknote
	} from 'lucide-svelte';
	import { booking, type BookedOrder } from '../../../lib/state/booking.svelte';

	let statusFilter = $state<'All' | 'Confirmed' | 'Completed' | 'Cancelled'>('All');

	const filteredOrders = $derived(
		booking.history.filter((order) => statusFilter === 'All' || order.status === statusFilter)
	);

	function handleCancel(orderId: string) {
		const target = booking.history.find((o) => o.id === orderId);
		if (target) {
			target.status = 'Cancelled';
		}
	}

	function handleBookAgain(order: BookedOrder) {
		booking.selectService(order.service);
		goto(`/slot-select?service=${order.service.id}`);
	}
</script>

<div class="w-full space-y-8">
	<!-- Header & Filter Pills -->
	<section class="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
		<div>
			<h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight">Booking History</h1>
			<p class="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 mt-1.5">
				Track your upcoming visits, view service OTPs, or re-book past professionals.
			</p>
		</div>

		<!-- Status Filter Pills -->
		<div class="inline-flex items-center p-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] w-fit">
			{#each ['All', 'Confirmed', 'Completed', 'Cancelled'] as tab}
				<button
					onclick={() => (statusFilter = tab as 'All' | 'Confirmed' | 'Completed' | 'Cancelled')}
					class="px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer {statusFilter === tab
						? 'bg-black text-white dark:bg-white dark:text-black shadow-sm'
						: 'text-neutral-500 hover:text-black dark:hover:text-white'}"
				>
					{tab}
				</button>
			{/each}
		</div>
	</section>

	<!-- Orders List -->
	{#if filteredOrders.length === 0}
		<div
			class="rounded-[2.5rem] p-16 text-center backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 space-y-4"
		>
			<div class="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
				<Sparkles size={26} />
			</div>
			<h2 class="text-xl font-extrabold">No bookings here yet</h2>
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
			{#each filteredOrders as order (order.id)}
				<div
					in:fade={{ duration: 200 }}
					class="rounded-[2rem] p-6 sm:p-7 backdrop-blur-2xl bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10 shadow-sm flex flex-col justify-between gap-6"
				>
					<div class="space-y-4">
						<!-- Top Row: Order ID & Status Badge -->
						<div class="flex items-center justify-between gap-2">
							<span class="text-xs font-extrabold tracking-wider text-neutral-400 uppercase">
								Order #{order.id} • Booked {order.bookedAt}
							</span>

							<span
								class="px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 {order.status === 'Confirmed'
									? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
									: order.status === 'Completed'
										? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
										: 'bg-red-500/15 text-red-600 dark:text-red-400'}"
							>
								{#if order.status === 'Completed'}
									<CheckCircle2 size={13} />
								{:else if order.status === 'Cancelled'}
									<XCircle size={13} />
								{/if}
								{order.status}
							</span>
						</div>

						<!-- Service & Provider -->
						<div class="flex items-start justify-between gap-4">
							<div>
								<h3 class="text-xl font-extrabold tracking-tight">{order.service.name}</h3>
								<p class="text-sm font-semibold text-neutral-600 dark:text-neutral-300 mt-0.5">
									{order.service.providerName}
								</p>
							</div>
							<div class="text-right shrink-0">
								<span class="text-2xl font-black">₹{order.service.price}</span>
								<span class="text-[11px] font-bold text-neutral-500 flex items-center justify-end gap-1 mt-0.5">
									{#if order.paymentMethod === 'pay_now'}
										<CreditCard size={12} class="text-emerald-500" /> Paid
									{:else}
										<Banknote size={12} class="text-amber-500" /> Pay After
									{/if}
								</span>
							</div>
						</div>

						<!-- Schedule & Address Details -->
						<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-xs font-semibold">
							<div class="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
								<Calendar size={14} class="text-amber-500 shrink-0" /> {order.date}
							</div>
							<div class="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
								<Clock size={14} class="text-blue-500 shrink-0" /> {order.timeSlot}
							</div>
							<div class="sm:col-span-2 flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
								<MapPin size={14} class="text-emerald-500 shrink-0" />
								<span>{order.locationType}: {order.address}</span>
							</div>
						</div>

						<!-- Active OTP Banner (Only shown for Confirmed upcoming visits) -->
						{#if order.status === 'Confirmed'}
							<div class="flex items-center justify-between px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
								<span class="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
									<KeyRound size={15} /> Share OTP on arrival
								</span>
								<span class="text-lg font-black tracking-[0.2em]">{order.otp}</span>
							</div>
						{/if}
					</div>

					<!-- Bottom Actions -->
					<div class="flex items-center justify-between gap-3 pt-4 border-t border-black/5 dark:border-white/10">
						{#if order.status === 'Confirmed'}
							<button
								onclick={() => handleCancel(order.id)}
								class="px-4 py-2.5 rounded-full text-xs font-bold text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors cursor-pointer"
							>
								Cancel Booking
							</button>
						{:else}
							<span></span>
						{/if}

						<button
							onclick={() => handleBookAgain(order)}
							class="px-5 py-2.5 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-all cursor-pointer"
						>
							<RotateCcw size={13} strokeWidth={2.5} /> Book Again
						</button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
<!-- src/routes/(app)/slot-select/+page.svelte -->
<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { fade } from 'svelte/transition';
	import {
		ArrowLeft,
		ArrowRight,
		Calendar,
		Clock,
		MapPin,
		Home,
		Briefcase,
		Building,
		Plus,
		Star,
		Zap,
		FileText,
		LoaderCircle
	} from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import {
		cancellationText,
		formatPrice,
		getService,
		isoDate,
		listServiceTimeSlots,
		totalPrice,
		type ServiceDetail,
		type ServiceItem,
		type TimeSlot
	} from '#lib/api/catalogue.ts';
	import { addressSummary, listAddresses, type Address } from '#lib/api/me.ts';
	import { onMount } from 'svelte';
	import { booking } from '#lib/state/booking.svelte.ts';

	// The service comes from ?service=<slug>, else from the booking draft.
	const serviceSlug = page.url.searchParams.get('service') ?? booking.draft.service?.id ?? null;

	let selectedService = $state<ServiceItem | ServiceDetail | null>(
		booking.draft.service && booking.draft.service.id === serviceSlug ? booking.draft.service : null
	);
	let serviceError = $state('');

	$effect(() => {
		if (!serviceSlug) {
			goto('/services', { replaceState: true });
			return;
		}
		// Always refresh so the price and details are current.
		getService(serviceSlug)
			.then((s) => (selectedService = s))
			.catch((e) => (serviceError = errorMessage(e)));
	});

	// The next 6 days.
	const dates = Array.from({ length: 6 }, (_, i) => {
		const d = new Date();
		d.setDate(d.getDate() + i);
		return {
			iso: isoDate(d),
			dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
			dayNum: d.getDate(),
			month: d.toLocaleDateString('en-IN', { month: 'short' }),
			full: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })
		};
	});

	let selectedDateIso = $state(
		dates.some((d) => d.iso === booking.draft.dateIso) ? booking.draft.dateIso : dates[0].iso
	);
	const selectedDate = $derived(dates.find((d) => d.iso === selectedDateIso) ?? dates[0]);

	let slots = $state<TimeSlot[]>([]);
	let slotsLoading = $state(true);
	let slotsError = $state('');
	let selectedSlotId = $state<number | null>(booking.draft.timeSlotId);
	const selectedSlot = $derived(slots.find((s) => s.id === selectedSlotId && s.available) ?? null);

	// Load this service's slots for the chosen date (closed when passed or the provider is full);
	// keep the choice if it is still free, else pick the first free one.
	let requestNo = 0;
	$effect(() => {
		const date = selectedDateIso;
		if (!serviceSlug) return;
		const mine = ++requestNo;
		slotsLoading = true;
		slotsError = '';
		listServiceTimeSlots(serviceSlug, date)
			.then((result) => {
				if (mine !== requestNo) return;
				slots = result.slots;
				const current = result.slots.find((s) => s.id === selectedSlotId && s.available);
				selectedSlotId = current?.id ?? result.slots.find((s) => s.available && !s.isExpress)?.id ?? result.slots.find((s) => s.available)?.id ?? null;
			})
			.catch((e) => {
				if (mine === requestNo) slotsError = errorMessage(e);
			})
			.finally(() => {
				if (mine === requestNo) slotsLoading = false;
			});
	});

	function slotTag(slot: TimeSlot): string {
		if (slot.isExpress) return 'Fastest';
		const hour = Number(slot.startsAt?.slice(0, 2) ?? 0);
		if (hour < 11) return 'Morning';
		if (hour < 14) return 'Late Morning';
		if (hour < 16) return 'Afternoon';
		if (hour < 18) return 'Evening';
		return 'Late Evening';
	}

	const REASON_TEXT: Record<NonNullable<TimeSlot['reason']>, string> = {
		past: 'Passed',
		express_today_only: 'Today only',
		no_same_day: 'Not today',
		full: 'Full'
	};

	// Where: one of the saved addresses (added on the profile page).
	let addresses = $state<Address[]>([]);
	let addressesLoading = $state(true);
	let addressesError = $state('');
	let selectedAddressId = $state<string | null>(booking.draft.addressId);
	let notes = $state(booking.draft.notes);

	/** Localities this provider works in (known once the full service has loaded). */
	const servedAreas = $derived(
		selectedService && 'provider' in selectedService
			? new Set(selectedService.provider.serviceAreas.map((a) => a.id))
			: null
	);
	const isServed = (a: Address) => !servedAreas || (a.localityId !== null && servedAreas.has(a.localityId));
	const selectedAddress = $derived(addresses.find((a) => a.id === selectedAddressId) ?? null);

	onMount(async () => {
		try {
			addresses = await listAddresses();
		} catch (e) {
			addressesError = errorMessage(e);
		} finally {
			addressesLoading = false;
		}
	});

	// Pick the default address (or the first one the provider serves) when nothing usable is chosen.
	$effect(() => {
		if (addressesLoading || (selectedAddress && isServed(selectedAddress))) return;
		const pick = addresses.find((a) => a.isDefault && isServed(a)) ?? addresses.find(isServed);
		selectedAddressId = pick?.id ?? null;
	});

	const TYPE_ICON = { home: Home, office: Briefcase, other: Building };
	const TYPE_LABEL = { home: 'Home', office: 'Office', other: 'Other' };

	const canContinue = $derived(
		!!selectedService && !!selectedSlot && !!selectedAddress && isServed(selectedAddress)
	);

	function handleProceedToConfirm() {
		if (!selectedService || !selectedSlot) return;
		booking.draft = {
			...booking.draft,
			service: selectedService,
			date: selectedDate.full,
			dateIso: selectedDate.iso,
			timeSlot: selectedSlot.label,
			timeSlotId: selectedSlot.id,
			addressId: selectedAddress!.id,
			addressText: `${TYPE_LABEL[selectedAddress!.locationType]}: ${addressSummary(selectedAddress!)}`,
			notes
		};
		goto('/confirm');
	}
</script>

<div class="w-full space-y-8">
	<!-- Back Navigation & Title -->
	<div class="space-y-3">
		<a
			href="/services"
			class="inline-flex items-center gap-2 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white transition-colors"
		>
			<ArrowLeft size={16} /> Back to Service
		</a>
		<h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">
			Select <span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-600">Time Slot</span>
		</h1>
		<p class="text-sm text-neutral-500 dark:text-neutral-400">
			Choose when and where you want the professional to arrive.
		</p>
	</div>

	<!-- 2-Column Layout: Left Controls (8 cols) + Right Summary (4 cols) -->
	<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
		<!-- Left: Date, Time & Address Selection -->
		<div class="lg:col-span-8 space-y-6">
			<!-- 1. Date Picker -->
			<section
				class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5"
			>
				<div class="flex items-center gap-2.5">
					<div class="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
						<Calendar size={18} />
					</div>
					<div>
						<h2 class="font-extrabold text-lg">1. Choose Date</h2>
						<p class="text-xs text-neutral-500 dark:text-neutral-400">Available dates in Kozhikode</p>
					</div>
				</div>

				<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
					{#each dates as d}
						{@const isSelected = selectedDateIso === d.iso}
						<button
							onclick={() => (selectedDateIso = d.iso)}
							class="p-4 rounded-2xl border text-center transition-all cursor-pointer {isSelected
								? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-md scale-[1.02]'
								: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent hover:border-neutral-300 dark:hover:border-neutral-700'}"
						>
							<span class="text-[11px] font-bold uppercase block opacity-75">{d.dayName}</span>
							<span class="text-2xl font-black block my-0.5">{d.dayNum}</span>
							<span class="text-[11px] font-semibold opacity-75">{d.month}</span>
						</button>
					{/each}
				</div>
			</section>

			<!-- 2. Time Slot Picker -->
			<section
				class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5"
			>
				<div class="flex items-center gap-2.5">
					<div class="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center">
						<Clock size={18} />
					</div>
					<div>
						<h2 class="font-extrabold text-lg">2. Choose Time Window</h2>
						<p class="text-xs text-neutral-500 dark:text-neutral-400">Professional will arrive within this slot</p>
					</div>
				</div>

				{#if slotsError}
					<p role="alert" class="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm font-semibold text-red-600 dark:text-red-400">
						{slotsError}
					</p>
				{:else if slotsLoading && slots.length === 0}
					<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
						<LoaderCircle size={14} class="animate-spin" /> Loading time slots…
					</p>
				{:else if !slots.some((s) => s.available)}
					<p class="text-sm font-semibold text-neutral-500">No time slots left on this day. Please pick another date.</p>
				{/if}

				<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 transition-opacity {slotsLoading ? 'opacity-50' : ''}">
					{#each slots as slot (slot.id)}
						{@const isSelected = selectedSlotId === slot.id && slot.available}
						<button
							onclick={() => (selectedSlotId = slot.id)}
							disabled={!slot.available}
							title={slot.available
								? undefined
								: slot.reason === 'full'
									? 'The provider is fully booked in this slot'
									: slot.reason === 'no_same_day'
										? 'This service takes bookings from tomorrow'
										: 'Not available for this date'}
							class="p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 disabled:opacity-40 disabled:cursor-not-allowed {isSelected
								? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-md'
								: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent enabled:hover:border-neutral-300 dark:enabled:hover:border-neutral-700 cursor-pointer'}"
						>
							<div class="flex items-center justify-between">
								<span
									class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full {slot.isExpress
										? 'bg-amber-500 text-black'
										: isSelected
											? 'bg-white/20 dark:bg-black/15'
											: 'bg-black/5 dark:bg-white/10 text-neutral-500 dark:text-neutral-300'}"
								>
									{#if slot.isExpress}<Zap size={10} class="inline mr-0.5" />{/if}{slotTag(slot)}
								</span>
								{#if !slot.available}
									<span class="text-[10px] font-bold text-neutral-500">{slot.reason ? REASON_TEXT[slot.reason] : 'Unavailable'}</span>
								{/if}
							</div>
							<span class="font-bold text-sm">{slot.label}</span>
						</button>
					{/each}
				</div>
			</section>

			<!-- 3. Service Address & Notes -->
			<section
				class="rounded-[2rem] p-6 sm:p-8 backdrop-blur-3xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 shadow-sm space-y-5"
			>
				<div class="flex items-center gap-2.5">
					<div class="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
						<MapPin size={18} />
					</div>
					<div>
						<h2 class="font-extrabold text-lg">3. Service Address & Notes</h2>
						<p class="text-xs text-neutral-500 dark:text-neutral-400">Confirm where the technician should visit</p>
					</div>
				</div>

				<!-- Saved addresses -->
				{#if addressesLoading}
					<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
						<LoaderCircle size={14} class="animate-spin" /> Loading your addresses…
					</p>
				{:else if addressesError}
					<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{addressesError}</p>
				{:else}
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Service address">
						{#each addresses as a (a.id)}
							{@const Icon = TYPE_ICON[a.locationType]}
							{@const served = isServed(a)}
							{@const isSelected = selectedAddressId === a.id}
							<button
								role="radio"
								aria-checked={isSelected}
								disabled={!served}
								onclick={() => (selectedAddressId = a.id)}
								class="p-4 rounded-2xl border text-left transition-all flex items-start gap-3 disabled:opacity-50 disabled:cursor-not-allowed {isSelected
									? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-md'
									: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent enabled:hover:border-neutral-300 dark:enabled:hover:border-neutral-700 cursor-pointer'}"
							>
								<Icon size={18} class="shrink-0 mt-0.5" />
								<span class="min-w-0">
									<span class="flex items-center gap-2 text-sm font-extrabold">
										{a.label || TYPE_LABEL[a.locationType]}
										{#if a.isDefault}<span class="text-[10px] font-bold uppercase opacity-60">Default</span>{/if}
									</span>
									<span class="block text-xs font-medium opacity-75 mt-0.5">{addressSummary(a)}</span>
									{#if !served}
										<span class="block text-[11px] font-bold mt-1 text-red-600 dark:text-red-400">
											This provider doesn't work in {a.localityName ?? 'this area'}
										</span>
									{/if}
								</span>
							</button>
						{/each}
						<a
							href="/profile"
							class="p-4 rounded-2xl border border-dashed border-black/15 dark:border-white/15 text-sm font-bold text-neutral-500 hover:text-black dark:hover:text-white flex items-center justify-center gap-2"
						>
							<Plus size={16} /> Add or edit addresses
						</a>
					</div>
					{#if addresses.length > 0 && !addresses.some(isServed)}
						<p class="text-xs font-semibold text-red-600 dark:text-red-400">
							This provider doesn't serve any of your saved areas. Add an address in an area they cover, or choose another provider.
						</p>
					{/if}
				{/if}

				<div class="space-y-3">
					<div class="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10">
						<FileText size={16} class="text-neutral-400 mt-1 shrink-0" />
						<textarea
							bind:value={notes}
							rows="2"
							placeholder="Optional instructions (e.g., gate code, bring ladder, call on arrival)..."
							class="w-full bg-transparent text-sm font-medium focus:outline-none resize-none placeholder:text-neutral-400"
						></textarea>
					</div>
				</div>
			</section>
		</div>

		<!-- Right: Sticky Booking Summary -->
		<aside
			in:fade={{ duration: 250 }}
			class="lg:col-span-4 lg:sticky lg:top-28 rounded-[2rem] p-6 sm:p-7 backdrop-blur-3xl bg-white/85 dark:bg-neutral-900/70 border border-white/60 dark:border-white/10 shadow-xl space-y-6"
		>
			{#if !selectedService}
				{#if serviceError}
					<p role="alert" class="text-sm font-semibold text-red-600 dark:text-red-400">{serviceError}</p>
					<a href="/services" class="inline-block text-sm font-bold underline">Browse services</a>
				{:else}
					<p class="text-sm font-semibold text-neutral-500 inline-flex items-center gap-2">
						<LoaderCircle size={14} class="animate-spin" /> Loading service…
					</p>
				{/if}
			{:else}
				<div>
					<span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-500">
						Selected Service
					</span>
					<h3 class="text-xl font-black tracking-tight mt-1">{selectedService.name}</h3>
					<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mt-1">
						{selectedService.providerName} • {selectedService.location}
					</p>
					<div class="inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold">
						<Star size={12} class="fill-current" /> {selectedService.rating} ({selectedService.reviews} reviews)
					</div>
				</div>

				<div class="space-y-3 py-4 border-y border-black/5 dark:border-white/10 text-xs font-semibold">
					<div class="flex justify-between">
						<span class="text-neutral-500">Date</span>
						<span class="font-bold text-neutral-900 dark:text-white">{selectedDate.full}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-neutral-500">Time Slot</span>
						<span class="font-bold text-neutral-900 dark:text-white">{selectedSlot?.label ?? 'Not chosen'}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-neutral-500">Duration</span>
						<span class="font-bold text-neutral-900 dark:text-white">{selectedService.duration}</span>
					</div>
					<div class="flex justify-between">
						<span class="text-neutral-500">Address</span>
						<span class="font-bold text-neutral-900 dark:text-white text-right">
							{selectedAddress ? selectedAddress.label || TYPE_LABEL[selectedAddress.locationType] : 'Not chosen'}
						</span>
					</div>
				</div>

				<div class="flex items-center justify-between">
					<span class="text-sm font-bold text-neutral-500">Total Payable</span>
					<span class="text-3xl font-black">{formatPrice(totalPrice(selectedService))}</span>
				</div>

				<button
					onclick={handleProceedToConfirm}
					disabled={!canContinue}
					class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all shadow-lg cursor-pointer"
				>
					Continue to Confirmation <ArrowRight size={18} />
				</button>
				<p class="text-[11px] text-neutral-500 dark:text-neutral-400 text-center">
					{cancellationText(selectedService.policy)}
				</p>
			{/if}
		</aside>
	</div>
</div>
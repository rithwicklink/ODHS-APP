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
		Star,
		Zap,
		FileText
	} from 'lucide-svelte';
	import { servicesData } from '../../../lib/data/services';
	import { booking } from '../../../lib/state/booking.svelte';

	// Resolve selected service from URL (?service=...) or existing draft
	const serviceId = $derived(page.url.searchParams.get('service'));
	const selectedService = $derived(
		servicesData.find((s) => s.id === serviceId) ?? booking.draft.service ?? servicesData[0]
	);

	// Generate next 6 days dynamically
	const dates = Array.from({ length: 6 }, (_, i) => {
		const d = new Date();
		d.setDate(d.getDate() + i);
		return {
			dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
			dayNum: d.getDate(),
			month: d.toLocaleDateString('en-IN', { month: 'short' }),
			full: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })
		};
	});

	const timeSlots = [
		{ id: 'express', label: 'Express (Within 60 mins)', tag: 'Fastest', express: true },
		{ id: 'm1', label: '09:00 AM - 11:00 AM', tag: 'Morning', express: false },
		{ id: 'm2', label: '11:00 AM - 01:00 PM', tag: 'Late Morning', express: false },
		{ id: 'a1', label: '02:00 PM - 04:00 PM', tag: 'Afternoon', express: false },
		{ id: 'a2', label: '04:00 PM - 06:00 PM', tag: 'Evening', express: false },
		{ id: 'e1', label: '06:00 PM - 08:00 PM', tag: 'Late Evening', express: false }
	];

	let selectedDate = $state(booking.draft.date || dates[0].full);
	let selectedSlot = $state(booking.draft.timeSlot || timeSlots[1].label);
	let locationType = $state<'Home' | 'Office' | 'Other'>(booking.draft.locationType);
	let address = $state(booking.draft.address);
	let notes = $state(booking.draft.notes);

	function handleProceedToConfirm() {
		booking.draft = {
			...booking.draft,
			service: selectedService,
			date: selectedDate,
			timeSlot: selectedSlot,
			locationType,
			address,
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
			<ArrowLeft size={16} /> Back to Services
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
						{@const isSelected = selectedDate === d.full}
						<button
							onclick={() => (selectedDate = d.full)}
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

				<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
					{#each timeSlots as slot}
						{@const isSelected = selectedSlot === slot.label}
						<button
							onclick={() => (selectedSlot = slot.label)}
							class="p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 {isSelected
								? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-md'
								: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent hover:border-neutral-300 dark:hover:border-neutral-700'}"
						>
							<div class="flex items-center justify-between">
								<span
									class="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full {slot.express
										? 'bg-amber-500 text-black'
										: isSelected
											? 'bg-white/20 dark:bg-black/15'
											: 'bg-black/5 dark:bg-white/10 text-neutral-500 dark:text-neutral-300'}"
								>
									{#if slot.express}<Zap size={10} class="inline mr-0.5" />{/if}{slot.tag}
								</span>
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

				<!-- Address Type Pills -->
				<div class="flex gap-2 w-fit">
					{#each [
						{ id: 'Home', icon: Home },
						{ id: 'Office', icon: Briefcase },
						{ id: 'Other', icon: Building }
					] as loc}
						{@const Icon = loc.icon}
						<button
							onclick={() => (locationType = loc.id as 'Home' | 'Office' | 'Other')}
							class="px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer {locationType === loc.id
								? 'bg-black text-white dark:bg-white dark:text-black'
								: 'bg-black/5 dark:bg-white/5 text-neutral-500 hover:text-black dark:hover:text-white'}"
						>
							<Icon size={14} /> {loc.id}
						</button>
					{/each}
				</div>

				<div class="space-y-3">
					<input
						type="text"
						bind:value={address}
						placeholder="House/Flat No, Landmark, Area in Kozhikode..."
						class="w-full px-4 py-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
					/>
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
					<span class="font-bold text-neutral-900 dark:text-white">{selectedDate}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-neutral-500">Time Slot</span>
					<span class="font-bold text-neutral-900 dark:text-white">{selectedSlot}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-neutral-500">Duration</span>
					<span class="font-bold text-neutral-900 dark:text-white">{selectedService.duration}</span>
				</div>
				<div class="flex justify-between">
					<span class="text-neutral-500">Location</span>
					<span class="font-bold text-neutral-900 dark:text-white">{locationType}</span>
				</div>
			</div>

			<div class="flex items-center justify-between">
				<span class="text-sm font-bold text-neutral-500">Total Payable</span>
				<span class="text-3xl font-black">₹{selectedService.price}</span>
			</div>

			<button
				onclick={handleProceedToConfirm}
				disabled={!address.trim()}
				class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-95 disabled:opacity-40 transition-all shadow-lg cursor-pointer"
			>
				Continue to Confirmation <ArrowRight size={18} />
			</button>
		</aside>
	</div>
</div>
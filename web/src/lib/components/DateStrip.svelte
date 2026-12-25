<!-- A scrollable row of the next `days` dates (Today, Tomorrow, Wed 16 Dec, …). -->
<script lang="ts" module>
	export interface StripDate {
		/** YYYY-MM-DD */
		iso: string;
		dayName: string;
		dayNum: number;
		month: string;
		/** e.g. 'Dec 15, 2026' */
		full: string;
		/** e.g. 'December 2026' */
		monthYear: string;
	}

	import { isoDate } from '#lib/api/catalogue.ts';

	/** Today and the following days, in the browser's local time. */
	export function nextDates(days = 30): StripDate[] {
		return Array.from({ length: days }, (_, i) => {
			const d = new Date();
			d.setHours(12, 0, 0, 0);
			d.setDate(d.getDate() + i);
			return {
				iso: isoDate(d),
				dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
				dayNum: d.getDate(),
				month: d.toLocaleDateString('en-IN', { month: 'short' }),
				full: d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
				monthYear: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
			};
		});
	}
</script>

<script lang="ts">
	import { ChevronLeft, ChevronRight } from 'lucide-svelte';

	let {
		dates,
		selected = $bindable(),
		disabled = () => false,
		label = 'Choose a date'
	}: {
		dates: StripDate[];
		selected: string;
		/** Dates that can't be picked (shown faded). */
		disabled?: (iso: string) => boolean;
		label?: string;
	} = $props();

	let scroller = $state<HTMLDivElement>();
	let firstVisible = $state(0);

	// The month of the left-most visible date.
	const monthLabel = $derived(dates[firstVisible]?.monthYear ?? '');

	function onScroll() {
		if (!scroller) return;
		const first = scroller.querySelector<HTMLElement>('[data-date]');
		const width = first ? first.offsetWidth + 10 : 80;
		firstVisible = Math.min(dates.length - 1, Math.max(0, Math.round(scroller.scrollLeft / width)));
	}

	function page(direction: 1 | -1) {
		scroller?.scrollBy({ left: direction * scroller.clientWidth * 0.8, behavior: 'smooth' });
	}

	// Keep the chosen date in view (e.g. when it was preset), scrolling only the strip.
	$effect(() => {
		const iso = selected;
		const el = scroller?.querySelector<HTMLElement>(`[data-date="${iso}"]`);
		if (!scroller || !el) return;
		const left = el.offsetLeft; // the strip is the offset parent (relative)
		if (left < scroller.scrollLeft || left + el.offsetWidth > scroller.scrollLeft + scroller.clientWidth) {
			scroller.scrollLeft = left;
		}
	});
</script>

<div class="space-y-3">
	<div class="flex items-center justify-between gap-2">
		<span class="text-sm font-extrabold" aria-live="polite">{monthLabel}</span>
		<div class="flex gap-1.5">
			<button
				type="button"
				onclick={() => page(-1)}
				aria-label="Earlier dates"
				class="p-2 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
			>
				<ChevronLeft size={16} />
			</button>
			<button
				type="button"
				onclick={() => page(1)}
				aria-label="Later dates"
				class="p-2 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
			>
				<ChevronRight size={16} />
			</button>
		</div>
	</div>
	<div
		bind:this={scroller}
		onscroll={onScroll}
		role="radiogroup"
		aria-label={label}
		class="relative flex gap-2.5 overflow-x-auto snap-x pb-2 [scrollbar-width:thin]"
	>
		{#each dates as d (d.iso)}
			{@const isSelected = selected === d.iso}
			{@const off = disabled(d.iso)}
			<button
				type="button"
				role="radio"
				aria-checked={isSelected}
				aria-label="{d.dayName}, {d.full}"
				data-date={d.iso}
				disabled={off}
				onclick={() => (selected = d.iso)}
				class="snap-start shrink-0 w-[4.75rem] p-3 rounded-2xl border text-center transition-all disabled:opacity-35 disabled:cursor-not-allowed {isSelected
					? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white shadow-md'
					: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent enabled:hover:border-neutral-300 dark:enabled:hover:border-neutral-700 cursor-pointer'}"
			>
				<span class="text-[10px] font-bold uppercase block opacity-75 truncate">{d.dayName}</span>
				<span class="text-xl font-black block my-0.5">{d.dayNum}</span>
				<span class="text-[10px] font-semibold opacity-75">{d.month}</span>
			</button>
		{/each}
	</div>
</div>

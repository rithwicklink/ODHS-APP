<!--
	Small notices when a booking changes on the provider's side (accepted, declined,
	no answer, started, completed, time change answered). Checks every 20 seconds
	while the site is open; the browser remembers the last state it saw, so changes
	made while the customer was away show on their next visit.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import { X, BellRing } from 'lucide-svelte';
	import { formatDate, listBookings, type Booking } from '#lib/api/bookings.ts';
	import { booking as bookingStore } from '#lib/state/booking.svelte.ts';
	import { session } from '#lib/state/session.svelte.ts';

	const CHECK_MS = 20_000;
	const HIDE_MS = 20_000;
	const KEEP = 150;
	/** Bookings made this recently that we have not seen yet still get a notice. */
	const NEW_BOOKING_MS = 7 * 24 * 3600_000;

	interface Notice {
		id: number;
		text: string;
		href: string;
		link: string;
		tone: 'good' | 'bad' | 'info';
	}

	let notices = $state<Notice[]>([]);
	let nextId = 0;

	const storageKey = () => `need.bookingStates.${session.user?.id ?? 'anon'}`;

	function readSeen(): Record<string, string> | null {
		try {
			const raw = localStorage.getItem(storageKey());
			return raw ? JSON.parse(raw) : null;
		} catch {
			return null;
		}
	}

	function writeSeen(seen: Record<string, string>) {
		try {
			const entries = Object.entries(seen).slice(-KEEP);
			localStorage.setItem(storageKey(), JSON.stringify(Object.fromEntries(entries)));
		} catch {
			// storage blocked: notices just won't survive a reload
		}
	}

	/** What we compare: status, why it was cancelled, and the latest time change. */
	function signature(b: Booking): string {
		const last = b.reschedules.at(-1);
		return [b.status, b.cancelCode ?? '', last ? `${last.requestedAt}:${last.status}` : ''].join('|');
	}

	/** The notice for a change, or null when the customer made it themselves. */
	function describe(b: Booking, before: string): Omit<Notice, 'id'> | null {
		const [oldStatus] = before.split('|');
		const href = `/history/${b.code}`;
		const who = b.provider.name;
		if (b.status !== oldStatus) {
			switch (b.status) {
				case 'accepted':
					return { text: `${who} accepted your ${b.service.name} booking`, href, link: 'View', tone: 'good' };
				case 'in_progress':
					return { text: `Your ${b.service.name} job has started`, href, link: 'View', tone: 'info' };
				case 'completed':
					return { text: `${b.service.name} is done. How did it go?`, href, link: 'Rate it', tone: 'good' };
				case 'cancelled':
					if (b.cancelCode === 'declined')
						return { text: `${who} couldn't take your ${b.service.name} booking`, href, link: 'See other providers', tone: 'bad' };
					if (b.cancelCode === 'no_response')
						return { text: `${who} didn't respond in time`, href, link: 'See other providers', tone: 'bad' };
					if (b.cancelCode === 'customer') return null;
					return { text: `Your ${b.service.name} booking was cancelled`, href, link: 'View', tone: 'bad' };
				default:
					return null;
			}
		}
		const last = b.reschedules.at(-1);
		if (!last) return null;
		if (last.status === 'accepted')
			return {
				text: `Your new time was accepted: ${formatDate(last.toDate)}, ${last.toSlot}`,
				href,
				link: 'View',
				tone: 'good'
			};
		if (last.status === 'declined')
			return { text: `${who} couldn't move your booking. The original time stays.`, href, link: 'View', tone: 'bad' };
		if (last.status === 'expired')
			return { text: `No answer to your time change. The original time stays.`, href, link: 'View', tone: 'bad' };
		return null;
	}

	function show(n: Omit<Notice, 'id'>) {
		const notice = { ...n, id: ++nextId };
		notices = [...notices, notice].slice(-3);
		setTimeout(() => dismiss(notice.id), HIDE_MS);
	}

	function dismiss(id: number) {
		notices = notices.filter((n) => n.id !== id);
	}

	let checking = false;
	async function check() {
		if (checking || session.status !== 'signed_in') return;
		checking = true;
		try {
			const [upcoming, past] = await Promise.all([listBookings('upcoming', 50), listBookings('past', 10)]);
			bookingStore.upcomingCount = upcoming.total;
			const seen = readSeen();
			const next: Record<string, string> = { ...(seen ?? {}) };
			for (const b of [...upcoming.items, ...past.items]) {
				const now = signature(b);
				// A recent booking not seen yet (e.g. declined before the first check) started out waiting.
				const recent = Date.now() - Date.parse(b.createdAt) < NEW_BOOKING_MS;
				const before = seen?.[b.code] ?? (seen && recent ? 'searching||' : undefined);
				if (before !== undefined && before !== now) {
					const n = describe(b, before);
					if (n) show(n);
				}
				delete next[b.code]; // re-add at the end (most recent kept)
				next[b.code] = now;
			}
			writeSeen(next);
		} catch {
			// offline or signed out: try again next time
		} finally {
			checking = false;
		}
	}

	onMount(() => {
		check();
		const timer = setInterval(() => !document.hidden && check(), CHECK_MS);
		const onVisible = () => !document.hidden && check();
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	const TONE = {
		good: 'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-100',
		bad: 'border-red-500/30 bg-red-50 dark:bg-red-950/80 text-red-900 dark:text-red-100',
		info: 'border-blue-500/30 bg-blue-50 dark:bg-blue-950/80 text-blue-900 dark:text-blue-100'
	};
</script>

<div
	class="pointer-events-none fixed bottom-24 md:bottom-6 right-4 left-4 sm:left-auto sm:w-[26rem] z-[55] space-y-2.5 print:hidden"
	aria-live="polite"
>
	{#each notices as n (n.id)}
		<div
			role="status"
			transition:fly={{ y: -12, duration: 250 }}
			class="pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl border shadow-lg backdrop-blur-xl {TONE[n.tone]}"
		>
			<BellRing size={17} class="shrink-0 mt-0.5" />
			<div class="flex-1 min-w-0 text-sm font-semibold">
				<p>{n.text}</p>
				<a href={n.href} onclick={() => dismiss(n.id)} class="text-xs font-extrabold underline">{n.link}</a>
			</div>
			<button type="button" onclick={() => dismiss(n.id)} aria-label="Dismiss" class="p-1 rounded-full hover:bg-black/10 cursor-pointer">
				<X size={14} />
			</button>
		</div>
	{/each}
</div>

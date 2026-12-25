<!-- src/routes/(app)/+layout.svelte -->
<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { session } from '#lib/state/session.svelte.ts';
	import { fade, fly } from 'svelte/transition';
	import { quintOut } from 'svelte/easing';
	import { Sun, Moon, History, LogOut, User } from 'lucide-svelte';
	import { onMount } from 'svelte';
	import { booking } from '#lib/state/booking.svelte.ts';
	import StatusNotices from '#lib/components/StatusNotices.svelte';

	let { children } = $props();
	let isDark = $state(false);

	onMount(() => {
		isDark = document.documentElement.classList.contains('dark');
	});

	// Dot on the History icon while there are upcoming bookings.
	$effect(() => {
		if (session.status === 'signed_in') booking.refreshUpcoming();
	});

	function toggleTheme() {
		isDark = !isDark;
		document.documentElement.classList.toggle('dark', isDark);
	}

	async function handleLogout() {
		await session.logout();
		await goto('/', { replaceState: true });
	}

	const navItems = [
		{ name: 'Home', href: '/dashboard' },
		{ name: 'Services', href: '/services' },
		{ name: 'Sales', href: '/sales' }
	];
</script>

<div class="min-h-screen relative bg-[#f4f5f7] dark:bg-[#050506] print:bg-white text-neutral-900 dark:text-neutral-100 transition-colors duration-500 overflow-x-hidden">
	<StatusNotices />
	<!-- Subtle Architectural Background Grid -->
	<div class="print:hidden fixed inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none z-0"></div>

	<!-- Ambient Background Glows -->
	<div class="print:hidden fixed top-[-15%] left-[-5%] w-[45vw] h-[45vw] bg-amber-500/15 dark:bg-amber-500/10 rounded-full blur-[160px] pointer-events-none z-0"></div>
	<div class="print:hidden fixed top-[20%] right-[-10%] w-[40vw] h-[40vw] bg-orange-600/10 dark:bg-orange-500/10 rounded-full blur-[150px] pointer-events-none z-0"></div>
	<div class="print:hidden fixed bottom-[-15%] left-[25%] w-[50vw] h-[40vw] bg-blue-500/10 dark:bg-blue-500/10 rounded-full blur-[160px] pointer-events-none z-0"></div>

	<!-- Full-Width Floating Glassmorphic Navbar -->
	<header class="print:hidden fixed top-5 left-0 right-0 w-full px-4 sm:px-8 lg:px-12 xl:px-16 z-50">
		<nav class="w-full backdrop-blur-2xl bg-white/70 dark:bg-neutral-900/75 border border-white/60 dark:border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.5)] rounded-full px-6 py-3.5 flex justify-between items-center transition-all">
			<!-- Brand -->
			<a href="/dashboard" class="flex items-center gap-3 font-extrabold text-xl tracking-tight">
				<div class="w-9 h-9 rounded-full bg-black dark:bg-white text-white dark:text-black flex items-center justify-center text-sm font-black shadow-md">
					K
				</div>
				<span>Need<span class="text-amber-500">.</span></span>
			</a>

			<!-- Center Navigation Pills (HOME, SERVICES, SALES) -->
			<div class="hidden md:flex items-center bg-black/5 dark:bg-white/5 rounded-full p-1 border border-black/5 dark:border-white/10">
				{#each navItems as item}
					{@const isActive = page.url.pathname.startsWith(item.href)}
					<a
						href={item.href}
						class="px-7 py-2 rounded-full text-sm font-bold transition-all duration-300 {isActive ? 'bg-black text-white dark:bg-white dark:text-black shadow-sm' : 'text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white'}"
					>
						{item.name}
					</a>
				{/each}
			</div>

			<!-- Right Actions: Booking History, Theme Toggle, Log Out -->
			<div class="flex items-center gap-2.5 sm:gap-3.5">
				<a
					href="/profile"
					class="p-2.5 rounded-full transition-colors {page.url.pathname.startsWith('/profile') ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10'}"
					title="My Profile"
					aria-label="My Profile"
				>
					<User size={18} />
				</a>

				<a
					href="/history"
					class="p-2.5 rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors relative"
					title="Booking History"
				>
					<History size={18} />
					{#if booking.upcomingCount > 0}
						<span class="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-500 rounded-full"></span>
					{/if}
				</a>

				<button
					onclick={toggleTheme}
					class="p-2.5 rounded-full bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
					title="Toggle Theme"
				>
					{#if isDark} <Sun size={18} class="text-amber-400" /> {:else} <Moon size={18} /> {/if}
				</button>

				<button
					onclick={handleLogout}
					class="px-5 py-2 rounded-full bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 text-xs sm:text-sm font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
				>
					<LogOut size={16} strokeWidth={2.5} />
					<span class="hidden sm:inline">Log out</span>
				</button>
			</div>
		</nav>

		<!-- Mobile Bottom Navigation Bar -->
		<div class="md:hidden fixed bottom-5 left-1/2 -translate-x-1/2 w-[92%] backdrop-blur-2xl bg-white/85 dark:bg-neutral-900/85 border border-white/40 dark:border-white/10 shadow-2xl rounded-full p-1.5 flex justify-around items-center z-50">
			{#each navItems as item}
				{@const isActive = page.url.pathname.startsWith(item.href)}
				<a
					href={item.href}
					class="flex-1 text-center py-2.5 rounded-full text-xs font-extrabold transition-all {isActive ? 'bg-black text-white dark:bg-white dark:text-black shadow-md' : 'text-neutral-500'}"
				>
					{item.name}
				</a>
			{/each}
		</div>
	</header>

	<!-- Full-Width Fluid Page Container -->
	<main class="relative pt-28 pb-28 print:p-0 w-full px-4 sm:px-8 lg:px-12 xl:px-16">
		{#key page.url.pathname}
			<div in:fly={{ y: 20, duration: 450, easing: quintOut, delay: 100 }} out:fade={{ duration: 150 }}>
				{@render children()}
			</div>
		{/key}
	</main>
</div>
<!-- src/routes/(app)/sales/+page.svelte -->
<script lang="ts">
	import { fade, fly, scale } from 'svelte/transition';
	import {
		Search,
		ShoppingBag,
		Plus,
		Minus,
		Trash2,
		Star,
		MapPin,
		Sparkles,
		Zap,
		Wrench,
		LayoutGrid,
		X,
		ArrowRight,
		CreditCard,
		Banknote,
		CheckCircle2,
		Truck
	} from 'lucide-svelte';
	import { productsData, type ProductItem } from '../../../lib/data/products';
	import { sales, type ProductOrder } from '../../../lib/state/sales.svelte';

	const categories = [
		{ id: 'All', label: 'All Items', icon: LayoutGrid },
		{ id: 'Cleaning', label: 'Cleaning', icon: Sparkles },
		{ id: 'Electrical', label: 'Electrical', icon: Zap },
		{ id: 'Repair & Tools', label: 'Repair & Tools', icon: Wrench }
	];

	const categoryTheme: Record<
		ProductItem['category'],
		{ bg: string; iconColor: string; icon: typeof Sparkles }
	> = {
		Cleaning: {
			bg: 'from-emerald-500/15 via-teal-500/10 to-transparent',
			iconColor: 'text-emerald-600 dark:text-emerald-400',
			icon: Sparkles
		},
		Electrical: {
			bg: 'from-amber-500/15 via-orange-500/10 to-transparent',
			iconColor: 'text-amber-600 dark:text-amber-400',
			icon: Zap
		},
		'Repair & Tools': {
			bg: 'from-blue-500/15 via-cyan-500/10 to-transparent',
			iconColor: 'text-blue-600 dark:text-blue-400',
			icon: Wrench
		}
	};

	let selectedCategory = $state<string>('All');
	let searchQuery = $state('');

	// Instant Checkout Drawer State
	let isDrawerOpen = $state(false);
	let deliveryAddress = $state('Mavoor Road, Kozhikode');
	let paymentMethod = $state<'pay_now' | 'cod'>('cod');
	let isPlacingOrder = $state(false);
	let completedOrder = $state<ProductOrder | null>(null);

	const filteredProducts = $derived(
		productsData.filter((p) => {
			const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
			const q = searchQuery.trim().toLowerCase();
			const matchesSearch =
				!q ||
				p.name.toLowerCase().includes(q) ||
				p.sellerName.toLowerCase().includes(q) ||
				p.category.toLowerCase().includes(q);
			return matchesCat && matchesSearch;
		})
	);

	function openCheckout() {
		completedOrder = null;
		isDrawerOpen = true;
	}

	function handleInstantBuy() {
		if (!deliveryAddress.trim() || sales.bag.length === 0) return;
		isPlacingOrder = true;
		setTimeout(() => {
			completedOrder = sales.placeOrder(deliveryAddress, paymentMethod);
			isPlacingOrder = false;
		}, 600);
	}
</script>

<div class="w-full space-y-8">
	<!-- 1. CLEAN OPEN HEADER: TITLE + SEARCH + BAG BUTTON -->
	<section class="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
		<div>
			<span class="text-xs font-extrabold uppercase tracking-widest text-amber-500">
				KozhiCare Marketplace
			</span>
			<h1 class="text-4xl sm:text-5xl font-extrabold tracking-tight mt-1">
				Home & Repair Store
			</h1>
			<p class="text-sm sm:text-base text-neutral-500 dark:text-neutral-400 mt-1.5">
				Select multiple cleaning supplies, electricals, and tools from local Kozhikode stores and buy instantly.
			</p>
		</div>

		<div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
			<!-- Search Input -->
			<div
				class="flex items-center gap-2.5 px-4 h-12 rounded-2xl backdrop-blur-2xl bg-white/80 dark:bg-neutral-900/75 border border-black/10 dark:border-white/10 shadow-sm flex-1 sm:w-80 focus-within:ring-2 focus-within:ring-black dark:focus-within:ring-white transition-all"
			>
				<Search size={17} class="text-neutral-400 shrink-0" />
				<input
					type="text"
					bind:value={searchQuery}
					placeholder="Search brooms, LED bulbs, tool kits..."
					class="w-full bg-transparent text-sm font-medium focus:outline-none placeholder:text-neutral-400"
				/>
				{#if searchQuery}
					<button
						onclick={() => (searchQuery = '')}
						class="text-neutral-400 hover:text-black dark:hover:text-white cursor-pointer"
						aria-label="Clear search"
					>
						<X size={15} />
					</button>
				{/if}
			</div>

			<!-- Bag Trigger Button -->
			<button
				onclick={openCheckout}
				class="h-12 px-5 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2.5 hover:scale-[1.02] active:scale-95 transition-all shadow-md cursor-pointer"
			>
				<ShoppingBag size={17} />
				<span>Bag ({sales.totalCount})</span>
				{#if sales.totalPrice > 0}
					<span class="px-2 py-0.5 rounded-full bg-amber-500 text-black text-xs font-black">
						₹{sales.totalPrice}
					</span>
				{/if}
			</button>
		</div>
	</section>

	<!-- 2. COMPACT CATEGORY FILTER STRIP -->
	<section
		class="flex flex-wrap items-center justify-between gap-4 py-4 px-5 rounded-3xl backdrop-blur-2xl bg-white/70 dark:bg-neutral-900/55 border border-white/60 dark:border-white/10 shadow-sm"
	>
		<div class="flex flex-wrap items-center gap-2">
			{#each categories as cat}
				{@const Icon = cat.icon}
				{@const isActive = selectedCategory === cat.id}
				<button
					onclick={() => (selectedCategory = cat.id)}
					class="px-4 py-2 rounded-full text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer {isActive
						? 'bg-black text-white dark:bg-white dark:text-black shadow-md'
						: 'bg-black/[0.04] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/10'}"
				>
					<Icon size={15} />
					{cat.label}
				</button>
			{/each}
		</div>

		<span class="text-xs font-bold text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
			<Truck size={15} class="text-emerald-500" /> Same-day delivery across Kozhikode
		</span>
	</section>

	<!-- 3. PRODUCT GRID -->
	{#if filteredProducts.length === 0}
		<div
			class="rounded-[2rem] p-16 text-center backdrop-blur-2xl bg-white/75 dark:bg-neutral-900/60 border border-white/60 dark:border-white/10 space-y-3"
		>
			<p class="text-xl font-extrabold">No products found</p>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Try another keyword or switch category.
			</p>
			<button
				onclick={() => {
					selectedCategory = 'All';
					searchQuery = '';
				}}
				class="mt-2 px-6 py-3 rounded-full bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold cursor-pointer"
			>
				Show All Products
			</button>
		</div>
	{:else}
		<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
			{#each filteredProducts as product (product.id)}
				{@const qty = sales.getQuantity(product.id)}
				{@const theme = categoryTheme[product.category]}
				{@const CatIcon = theme.icon}

				<div
					in:fade={{ duration: 200 }}
					class="group rounded-[2rem] p-5 backdrop-blur-2xl bg-white/85 dark:bg-neutral-900/65 border border-black/[0.06] dark:border-white/10 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
				>
					<div>
						<!-- Visual Product Banner -->
						<div
							class="h-32 rounded-2xl bg-gradient-to-br {theme.bg} bg-neutral-100/80 dark:bg-neutral-800/50 p-4 flex flex-col justify-between mb-5"
						>
							<div class="flex items-center justify-between gap-2">
								<span
									class="px-3 py-1 rounded-full text-[11px] font-bold backdrop-blur-md bg-white/85 dark:bg-black/50 border border-black/5 dark:border-white/10"
								>
									{product.tag}
								</span>
								<span
									class="px-2.5 py-1 rounded-full text-[11px] font-extrabold backdrop-blur-md bg-white/85 dark:bg-black/50 text-amber-600 dark:text-amber-400 flex items-center gap-1"
								>
									<Star size={12} class="fill-current" /> {product.rating}
								</span>
							</div>

							<div class="flex items-end justify-between">
								<div
									class="w-10 h-10 rounded-xl bg-white/90 dark:bg-neutral-900/90 shadow-sm flex items-center justify-center {theme.iconColor}"
								>
									<CatIcon size={20} strokeWidth={2.2} />
								</div>
								<span class="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
									{product.unit}
								</span>
							</div>
						</div>

						<!-- Title & Seller Info -->
						<h3 class="font-extrabold text-lg tracking-tight leading-snug mb-1">
							{product.name}
						</h3>
						<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mb-3">
							<MapPin size={12} /> {product.sellerName} • {product.location}
						</p>
						<p class="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed mb-6">
							{product.description}
						</p>
					</div>

					<!-- Price & Multi-Item Add / Quantity Controls -->
					<div class="flex items-center justify-between pt-4 border-t border-black/[0.06] dark:border-white/10">
						<div>
							<div class="flex items-baseline gap-2">
								<span class="text-2xl font-black tracking-tight">₹{product.price}</span>
								{#if product.originalPrice}
									<span class="text-xs font-bold text-neutral-400 line-through">
										₹{product.originalPrice}
									</span>
								{/if}
							</div>
							<span class="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
								In Stock
							</span>
						</div>

						{#if qty === 0}
							<button
								onclick={() => sales.add(product)}
								class="px-5 py-2.5 rounded-full bg-black text-white dark:bg-white dark:text-black text-xs font-extrabold flex items-center gap-1.5 hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer"
							>
								<Plus size={15} strokeWidth={3} /> Add
							</button>
						{:else}
							<div
								class="flex items-center gap-2 p-1 rounded-full bg-black text-white dark:bg-white dark:text-black shadow-md"
							>
								<button
									onclick={() => sales.decrement(product.id)}
									class="w-8 h-8 rounded-full hover:bg-white/20 dark:hover:bg-black/10 flex items-center justify-center cursor-pointer"
								>
									<Minus size={14} strokeWidth={3} />
								</button>
								<span class="text-xs font-black min-w-[16px] text-center">{qty}</span>
								<button
									onclick={() => sales.add(product)}
									class="w-8 h-8 rounded-full hover:bg-white/20 dark:hover:bg-black/10 flex items-center justify-center cursor-pointer"
								>
									<Plus size={14} strokeWidth={3} />
								</button>
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<!-- 4. FLOATING MULTI-ITEM BUY BAR -->
	{#if sales.totalCount > 0 && !isDrawerOpen}
		<div
			in:fly={{ y: 30, duration: 300 }}
			out:fade={{ duration: 200 }}
			class="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 w-[92%] max-w-2xl z-40 rounded-full p-3 pl-6 backdrop-blur-3xl bg-black/90 dark:bg-white/95 text-white dark:text-black shadow-2xl border border-white/15 flex items-center justify-between gap-4"
		>
			<div class="flex items-center gap-3">
				<div class="w-9 h-9 rounded-full bg-amber-500 text-black flex items-center justify-center">
					<ShoppingBag size={16} />
				</div>
				<div>
					<span class="text-xs font-bold opacity-75 block">
						{sales.totalCount} {sales.totalCount === 1 ? 'item' : 'items'} selected
					</span>
					<span class="text-base font-black">₹{sales.totalPrice}</span>
				</div>
			</div>

			<button
				onclick={openCheckout}
				class="px-6 py-3 rounded-full bg-white text-black dark:bg-black dark:text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 hover:scale-105 active:scale-95 transition-all cursor-pointer"
			>
				Buy Instantly <ArrowRight size={16} />
			</button>
		</div>
	{/if}
</div>

<!-- 5. SLIDE-OVER INSTANT CHECKOUT DRAWER -->
<!-- 5. SLIDE-OVER INSTANT CHECKOUT DRAWER -->
{#if isDrawerOpen}
	<div
		in:fade={{ duration: 200 }}
		out:fade={{ duration: 150 }}
		class="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex justify-end"
	>
		<!-- Backdrop click to close -->
		<button
			onclick={() => (isDrawerOpen = false)}
			aria-label="Close checkout drawer"
			class="hidden sm:block flex-1 cursor-default"
		></button>

		<div
			in:fly={{ x: 400, duration: 300 }}
			out:fly={{ x: 400, duration: 200 }}
			class="w-full sm:max-w-md h-[100dvh] bg-white dark:bg-neutral-950 border-l border-black/10 dark:border-white/10 shadow-2xl flex flex-col"
		>
			<!-- Sticky Drawer Header (Always visible on mobile) -->
			<div class="shrink-0 flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
				<h2 class="text-lg font-extrabold flex items-center gap-2">
					<ShoppingBag size={19} /> Your Bag ({sales.totalCount})
				</h2>
				<button
					onclick={() => (isDrawerOpen = false)}
					class="px-3.5 py-2 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
					aria-label="Close"
				>
					<X size={16} /> Close
				</button>
			</div>

			{#if completedOrder}
				<!-- ORDER SUCCESS VIEW -->
				<div in:scale={{ duration: 250, start: 0.96 }} class="flex-1 overflow-y-auto p-6 flex flex-col justify-center text-center space-y-6">
					<div class="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
						<CheckCircle2 size={36} />
					</div>
					<div>
						<span class="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
							Order #{completedOrder.id}
						</span>
						<h2 class="text-2xl font-extrabold mt-2">Order Placed!</h2>
						<p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
							Your {completedOrder.items.length} item(s) will be delivered to <strong>{completedOrder.address}</strong> today.
						</p>
					</div>

					<div class="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] text-left space-y-2 text-xs font-semibold">
						{#each completedOrder.items as entry}
							<div class="flex justify-between">
								<span class="text-neutral-600 dark:text-neutral-300">
									{entry.quantity}x {entry.product.name}
								</span>
								<span class="font-bold">₹{entry.product.price * entry.quantity}</span>
							</div>
						{/each}
						<div class="flex justify-between pt-2 border-t border-black/10 dark:border-white/10 text-sm">
							<span class="font-bold">Total ({completedOrder.paymentMethod === 'pay_now' ? 'Paid' : 'COD'})</span>
							<span class="font-black">₹{completedOrder.total}</span>
						</div>
					</div>

					<button
						onclick={() => (isDrawerOpen = false)}
						class="w-full py-3.5 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm cursor-pointer"
					>
						Continue Shopping
					</button>
				</div>
			{:else}
				<!-- Scrollable Drawer Body -->
				<div class="flex-1 overflow-y-auto p-6 space-y-6">
					{#if sales.bag.length === 0}
						<div class="py-16 text-center space-y-2">
							<p class="font-bold text-neutral-500">Your bag is empty</p>
							<p class="text-xs text-neutral-400">Add cleaning supplies, electricals, or tools to buy.</p>
						</div>
					{:else}
						<!-- Selected Items List -->
						<div class="space-y-3">
							{#each sales.bag as entry (entry.product.id)}
								<div class="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04]">
									<div class="min-w-0">
										<h4 class="font-bold text-sm truncate">{entry.product.name}</h4>
										<p class="text-xs text-neutral-500">₹{entry.product.price} × {entry.quantity}</p>
									</div>

									<div class="flex items-center gap-2 shrink-0">
										<div class="flex items-center gap-1.5 p-1 rounded-full bg-white dark:bg-neutral-900 border border-black/10 dark:border-white/10">
											<button
												onclick={() => sales.decrement(entry.product.id)}
												class="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
											>
												<Minus size={12} />
											</button>
											<span class="text-xs font-black w-4 text-center">{entry.quantity}</span>
											<button
												onclick={() => sales.add(entry.product)}
												class="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
											>
												<Plus size={12} />
											</button>
										</div>
										<button
											onclick={() => sales.remove(entry.product.id)}
											class="p-1.5 text-neutral-400 hover:text-red-500 cursor-pointer"
											aria-label="Remove item"
										>
											<Trash2 size={15} />
										</button>
									</div>
								</div>
							{/each}
						</div>

						<!-- Delivery Address -->
						<div class="space-y-2">
							<label for="sales-address" class="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
								Delivery Address
							</label>
							<input
								id="sales-address"
								type="text"
								bind:value={deliveryAddress}
								placeholder="Enter your Kozhikode address..."
								class="w-full px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white"
							/>
						</div>

						<!-- Payment Method -->
						<div class="space-y-2">
							<span class="text-xs font-extrabold uppercase tracking-wider text-neutral-400 block">
								Payment Method
							</span>
							<div class="grid grid-cols-2 gap-2.5">
								<button
									onclick={() => (paymentMethod = 'cod')}
									class="p-3 rounded-2xl border text-left transition-all cursor-pointer {paymentMethod === 'cod'
										? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
										: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent'}"
								>
									<Banknote size={18} class="mb-1" />
									<span class="text-xs font-extrabold block">Pay on Delivery</span>
								</button>
								<button
									onclick={() => (paymentMethod = 'pay_now')}
									class="p-3 rounded-2xl border text-left transition-all cursor-pointer {paymentMethod === 'pay_now'
										? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white'
										: 'bg-black/[0.03] dark:bg-white/[0.04] border-transparent'}"
								>
									<CreditCard size={18} class="mb-1" />
									<span class="text-xs font-extrabold block">Pay Now (UPI)</span>
								</button>
							</div>
						</div>
					{/if}
				</div>

				<!-- Sticky Drawer Footer (Always clickable above bottom bar) -->
				{#if sales.bag.length > 0}
					<div class="shrink-0 p-6 border-t border-black/10 dark:border-white/10 bg-white dark:bg-neutral-950 space-y-4">
						<div class="flex items-center justify-between">
							<span class="text-sm font-bold text-neutral-500">Total Payable</span>
							<span class="text-2xl font-black">₹{sales.totalPrice}</span>
						</div>
						<button
							onclick={handleInstantBuy}
							disabled={isPlacingOrder || !deliveryAddress.trim()}
							class="w-full py-4 rounded-2xl bg-black dark:bg-white text-white dark:text-black font-extrabold text-sm flex items-center justify-center gap-2 hover:scale-[1.01] active:scale-95 disabled:opacity-40 transition-all shadow-lg cursor-pointer"
						>
							{#if isPlacingOrder}
								Placing Order...
							{:else}
								{paymentMethod === 'pay_now' ? `Pay ₹${sales.totalPrice} & Order` : 'Place Instant Order'}
								<ArrowRight size={17} />
							{/if}
						</button>
					</div>
				{/if}
			{/if}
		</div>
	</div>
{/if}
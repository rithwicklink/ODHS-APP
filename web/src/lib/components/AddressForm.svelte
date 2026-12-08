<!-- Add / edit a saved address (profile page). -->
<script lang="ts">
	import { Home, Briefcase, Building } from 'lucide-svelte';
	import { errorMessage } from '#lib/api/client.ts';
	import { LOCATION_TYPES, type Address, type AddressInput, type Locality, type LocationType } from '#lib/api/me.ts';

	interface Props {
		localities: Locality[];
		/** The address being edited; omit to add a new one. */
		address?: Address;
		onsave: (input: AddressInput) => Promise<void>;
		oncancel: () => void;
	}

	let { localities, address, onsave, oncancel }: Props = $props();

	// Form fields start from the address being edited (the form is re-created per address).
	// svelte-ignore state_referenced_locally
	const start = address;
	let locationType = $state<LocationType>(start?.locationType ?? 'home');
	let label = $state(start?.label ?? '');
	let localityId = $state<number | ''>(start?.localityId ?? '');
	let line1 = $state(start?.line1 ?? '');
	let line2 = $state(start?.line2 ?? '');
	let landmark = $state(start?.landmark ?? '');
	let pincode = $state(start?.pincode ?? '');
	let saving = $state(false);
	let errorText = $state('');

	const pincodeValid = $derived(pincode === '' || /^[1-9]\d{5}$/.test(pincode));
	const canSave = $derived(localityId !== '' && line1.trim().length > 0 && pincodeValid && !saving);

	const inputClass =
		'w-full px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 focus:border-amber-500 outline-none text-sm font-semibold transition-colors placeholder:text-neutral-400';

	function onLocalityChange() {
		const chosen = localities.find((l) => l.id === localityId);
		if (!pincode && chosen?.pincode) pincode = chosen.pincode;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!canSave || localityId === '') return;
		saving = true;
		errorText = '';
		try {
			await onsave({
				locationType,
				label: label.trim() || null,
				line1: line1.trim(),
				line2: line2.trim() || null,
				landmark: landmark.trim() || null,
				localityId,
				pincode: pincode || null
			});
		} catch (e) {
			errorText = errorMessage(e);
			saving = false;
		}
	}
</script>

<form onsubmit={submit} class="space-y-3">
	<div class="flex gap-2" role="radiogroup" aria-label="Address type">
		{#each LOCATION_TYPES as t}
			{@const Icon = t.value === 'home' ? Home : t.value === 'office' ? Briefcase : Building}
			<button
				type="button"
				role="radio"
				aria-checked={locationType === t.value}
				onclick={() => (locationType = t.value)}
				class="flex-1 py-2.5 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer {locationType === t.value
					? 'bg-amber-400 text-black'
					: 'bg-black/[0.04] dark:bg-white/[0.06] text-neutral-600 dark:text-neutral-300'}"
			>
				<Icon size={14} />
				{t.label}
			</button>
		{/each}
	</div>

	<select aria-label="Locality" bind:value={localityId} onchange={onLocalityChange} class={inputClass}>
		<option value="" disabled>Choose locality *</option>
		{#each localities as l}
			<option value={l.id}>{l.name}</option>
		{/each}
	</select>
	<input aria-label="House / flat / building" bind:value={line1} maxlength="200" placeholder="House / flat / building *" class={inputClass} />
	<input aria-label="Street / area" bind:value={line2} maxlength="200" placeholder="Street / area (optional)" class={inputClass} />
	<div class="grid grid-cols-5 gap-2">
		<input aria-label="Landmark" bind:value={landmark} maxlength="200" placeholder="Landmark (optional)" class="{inputClass} col-span-3" />
		<input
			aria-label="Pincode"
			inputmode="numeric"
			maxlength="6"
			placeholder="Pincode"
			value={pincode}
			oninput={(e) => {
				pincode = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
				e.currentTarget.value = pincode;
			}}
			class="{inputClass} col-span-2 {pincodeValid ? '' : '!border-red-500'}"
		/>
	</div>
	<input aria-label="Label" bind:value={label} maxlength="200" placeholder="Label, e.g. Mom's flat (optional)" class={inputClass} />

	{#if errorText}
		<p role="alert" class="text-xs font-semibold text-red-600 dark:text-red-400">{errorText}</p>
	{/if}

	<div class="flex gap-2 pt-1">
		<button
			type="submit"
			disabled={!canSave}
			class="flex-1 py-3 rounded-2xl bg-black dark:bg-white text-white dark:text-black text-xs font-extrabold disabled:opacity-40 cursor-pointer"
		>
			{saving ? 'Saving…' : address ? 'Save changes' : 'Save address'}
		</button>
		<button
			type="button"
			onclick={oncancel}
			class="px-5 py-3 rounded-2xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-bold cursor-pointer"
		>
			Cancel
		</button>
	</div>
</form>

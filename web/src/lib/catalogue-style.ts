/** Icons and colours for each service category (keyed by category code). */
import { Sparkles, Wrench, Zap, Wind, LayoutGrid } from 'lucide-svelte';

export interface CategoryStyle {
	icon: typeof Sparkles;
	/** Card header gradient. */
	bg: string;
	iconColor: string;
	/** Short label for filter pills. */
	label: string;
}

const STYLES: Record<string, CategoryStyle> = {
	cleaning: {
		icon: Sparkles,
		bg: 'from-emerald-500/15 via-teal-500/10 to-transparent',
		iconColor: 'text-emerald-600 dark:text-emerald-400',
		label: 'Cleaning'
	},
	plumbing: {
		icon: Wrench,
		bg: 'from-blue-500/15 via-cyan-500/10 to-transparent',
		iconColor: 'text-blue-600 dark:text-blue-400',
		label: 'Plumbing'
	},
	electrical: {
		icon: Zap,
		bg: 'from-amber-500/15 via-orange-500/10 to-transparent',
		iconColor: 'text-amber-600 dark:text-amber-400',
		label: 'Electrician'
	},
	ac_repair: {
		icon: Wind,
		bg: 'from-purple-500/15 via-indigo-500/10 to-transparent',
		iconColor: 'text-purple-600 dark:text-purple-400',
		label: 'AC Repair'
	}
};

const FALLBACK: CategoryStyle = {
	icon: LayoutGrid,
	bg: 'from-neutral-500/15 via-neutral-500/5 to-transparent',
	iconColor: 'text-neutral-600 dark:text-neutral-300',
	label: 'Other'
};

export const categoryStyle = (code: string): CategoryStyle => STYLES[code] ?? FALLBACK;

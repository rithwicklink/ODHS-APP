import { useColorScheme } from 'react-native';

/** Palette follows the customer web app: neutral glass surfaces with amber → orange accents. */
const light = {
	background: '#F4F5F7',
	surface: '#FFFFFF',
	surfaceMuted: '#EEEFF2',
	border: 'rgba(0,0,0,0.07)',
	text: '#111113',
	textMuted: '#6B6B73',
	inverseBg: '#0A0A0B',
	inverseText: '#FFFFFF',
	accent: '#F59E0B',
	accentStrong: '#EA580C',
	accentSoft: 'rgba(245,158,11,0.14)',
	success: '#10B981',
	successSoft: 'rgba(16,185,129,0.14)',
	danger: '#EF4444',
	dangerSoft: 'rgba(239,68,68,0.12)',
	info: '#3B82F6',
	infoSoft: 'rgba(59,130,246,0.14)'
};

export type Palette = typeof light;

const dark: Palette = {
	background: '#050506',
	surface: '#141416',
	surfaceMuted: '#1D1D20',
	border: 'rgba(255,255,255,0.09)',
	text: '#F5F5F5',
	textMuted: '#A1A1AA',
	inverseBg: '#FFFFFF',
	inverseText: '#0A0A0B',
	accent: '#FBBF24',
	accentStrong: '#F97316',
	accentSoft: 'rgba(251,191,36,0.14)',
	success: '#34D399',
	successSoft: 'rgba(52,211,153,0.14)',
	danger: '#F87171',
	dangerSoft: 'rgba(248,113,113,0.14)',
	info: '#60A5FA',
	infoSoft: 'rgba(96,165,250,0.14)'
};

export function usePalette(): Palette {
	return useColorScheme() === 'dark' ? dark : light;
}

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const categoryColor: Record<string, string> = {
	Cleaning: '#10B981',
	Plumbing: '#3B82F6',
	Electrical: '#F59E0B',
	'AC Repair': '#8B5CF6'
};

export const categoryIcon = {
	Cleaning: 'sparkles-outline',
	Plumbing: 'water-outline',
	Electrical: 'flash-outline',
	'AC Repair': 'snow-outline'
} as const;

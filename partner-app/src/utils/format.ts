export function formatINR(amount: number): string {
	return '₹' + Math.round(amount).toLocaleString('en-IN');
}

export function formatPhone(phone: string): string {
	const digits = phone.replace(/\D/g, '');
	return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : phone;
}

export function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime(iso: string): string {
	return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function isSameDay(iso: string, ref = new Date()): boolean {
	const d = new Date(iso);
	return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
}

export function maskAccount(acc: string): string {
	return acc.length > 4 ? '•••• ' + acc.slice(-4) : acc;
}

export const isValidPhone = (v: string) => /^[6-9]\d{9}$/.test(v);
export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const isValidIfsc = (v: string) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.toUpperCase());

export function randomId(prefix: string, digits = 4): string {
	const min = 10 ** (digits - 1);
	return `${prefix}-${Math.floor(min + Math.random() * 9 * min)}`;
}

export function slugify(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/(^-|-$)/g, '');
}

export function newServiceId(name: string): string {
	return `${slugify(name) || 'service'}-${Date.now().toString(36)}`;
}

/** "2026-12-15" → "Tue, 15 Dec" (local date, no time-zone shift). */
export function formatJobDate(isoDate: string): string {
	const [y, m, d] = isoDate.split('-').map(Number);
	return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Minutes after midnight a slot label starts at, for sorting ("Express" first). */
export function slotStartMinutes(label: string): number {
	const match = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(label);
	if (!match) return -1;
	const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
	return hour * 60 + Number(match[2]);
}

/** 754 → "12:34" */
export function formatCountdown(totalSeconds: number): string {
	const s = Math.max(0, Math.floor(totalSeconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

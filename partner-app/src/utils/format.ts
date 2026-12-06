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

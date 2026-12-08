/** Profile, mobile number and saved addresses of the signed-in user (/v1/me), and localities (/v1/cities). */
import { apiRequest } from './client';
import type { OtpSent, User } from './auth';

export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';
export type LocationType = 'home' | 'office' | 'other';

export const GENDERS: { value: Gender; label: string }[] = [
	{ value: 'male', label: 'Male' },
	{ value: 'female', label: 'Female' },
	{ value: 'other', label: 'Other' },
	{ value: 'prefer_not_to_say', label: 'Prefer not to say' }
];

export const LOCATION_TYPES: { value: LocationType; label: string }[] = [
	{ value: 'home', label: 'Home' },
	{ value: 'office', label: 'Office' },
	{ value: 'other', label: 'Other' }
];

/** The only city we serve for now. */
export const CITY_SLUG = 'kozhikode';

export interface Me extends User {
	needsPhone: boolean;
	/** True until name, mobile number and at least one address are saved. */
	needsOnboarding: boolean;
	hasPartner: boolean;
}

export interface Address {
	id: string;
	locationType: LocationType;
	label: string | null;
	line1: string;
	line2: string | null;
	landmark: string | null;
	localityId: number | null;
	localityName: string | null;
	citySlug: string;
	cityName: string;
	pincode: string | null;
	isDefault: boolean;
}

export interface AddressInput {
	locationType: LocationType;
	label?: string | null;
	line1: string;
	line2?: string | null;
	landmark?: string | null;
	localityId: number;
	pincode?: string | null;
	isDefault?: boolean;
}

export interface Locality {
	id: number;
	name: string;
	pincode: string | null;
}

export const getMe = () => apiRequest<Me>('/me', { auth: true });

/** A new `phone` is saved unverified (no SMS service yet). */
export const updateMe = (changes: { fullName?: string; gender?: Gender | null; phone?: string }) =>
	apiRequest<Me>('/me', { method: 'PATCH', body: changes, auth: true });

// Verify the number with an SMS code. Not used by the screens until an SMS service is connected.
export const sendPhoneCode = (phone: string) =>
	apiRequest<OtpSent>('/me/phone/send', { body: { phone }, auth: true });

export const verifyPhone = (phone: string, code: string) =>
	apiRequest<Me>('/me/phone/verify', { body: { phone, code }, auth: true });

export const listAddresses = () => apiRequest<Address[]>('/me/addresses', { auth: true });

export const createAddress = (address: AddressInput) =>
	apiRequest<Address>('/me/addresses', { body: address, auth: true });

export const updateAddress = (id: string, changes: Partial<AddressInput>) =>
	apiRequest<Address>(`/me/addresses/${id}`, { method: 'PATCH', body: changes, auth: true });

export const deleteAddress = (id: string) =>
	apiRequest<null>(`/me/addresses/${id}`, { method: 'DELETE', auth: true });

export const listLocalities = (city = CITY_SLUG) => apiRequest<Locality[]>(`/cities/${city}/localities`);

/** One-line summary, e.g. "12/A Rose Villa, Nadakkavu". */
export function addressSummary(address: Address): string {
	return [address.line1, address.line2, address.localityName ?? address.cityName].filter(Boolean).join(', ');
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode, useRef } from 'react';
import {
	ActivityIndicator,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	type TextInputInstance,
	type TextInputProps,
	View,
	type ViewStyle
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { categoryColor, categoryIcon, radius, space, usePalette } from '@/theme';
import type { ServiceCategory } from '@/types/domain';

export type IconName = ComponentProps<typeof Ionicons>['name'];

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export function Screen({
	children,
	scroll = true,
	edges = ['top'],
	footer
}: {
	children: ReactNode;
	scroll?: boolean;
	edges?: Edge[];
	footer?: ReactNode;
}) {
	const c = usePalette();
	return (
		<SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.background }}>
			{scroll ? (
				<ScrollView contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
					{children}
				</ScrollView>
			) : (
				<View style={[styles.screenContent, { flex: 1 }]}>{children}</View>
			)}
			{footer ? <View style={[styles.footer, { borderTopColor: c.border, backgroundColor: c.background }]}>{footer}</View> : null}
		</SafeAreaView>
	);
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
	const c = usePalette();
	const base = [styles.card, { backgroundColor: c.surface, borderColor: c.border }, style];
	if (!onPress) return <View style={base}>{children}</View>;
	return (
		<Pressable onPress={onPress} style={({ pressed }) => [...base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
			{children}
		</Pressable>
	);
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: ViewStyle; gap?: number }) {
	return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

export function Title({ children, accent }: { children: ReactNode; accent?: string }) {
	const c = usePalette();
	return (
		<Text style={[styles.title, { color: c.text }]}>
			{children}
			{accent ? <Text style={{ color: c.accentStrong }}> {accent}</Text> : null}
		</Text>
	);
}

export function Subtitle({ children }: { children: ReactNode }) {
	const c = usePalette();
	return <Text style={[styles.subtitle, { color: c.textMuted }]}>{children}</Text>;
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
	const c = usePalette();
	return (
		<Row style={{ justifyContent: 'space-between', marginTop: space.lg, marginBottom: space.sm }}>
			<Text style={[styles.section, { color: c.text }]}>{title}</Text>
			{action ? (
				<Pressable onPress={onAction} hitSlop={8}>
					<Text style={{ color: c.accentStrong, fontWeight: '700', fontSize: 13 }}>{action}</Text>
				</Pressable>
			) : null}
		</Row>
	);
}

export function Label({ children }: { children: ReactNode }) {
	const c = usePalette();
	return <Text style={[styles.label, { color: c.textMuted }]}>{children}</Text>;
}

export function Body({ children, muted, bold, size = 14 }: { children: ReactNode; muted?: boolean; bold?: boolean; size?: number }) {
	const c = usePalette();
	return <Text style={{ color: muted ? c.textMuted : c.text, fontWeight: bold ? '700' : '500', fontSize: size, lineHeight: size * 1.4 }}>{children}</Text>;
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'accent' | 'outline' | 'danger' | 'ghost';

export function Button({
	title,
	onPress,
	variant = 'primary',
	icon,
	disabled,
	loading,
	style
}: {
	title: string;
	onPress?: () => void;
	variant?: ButtonVariant;
	icon?: IconName;
	disabled?: boolean;
	loading?: boolean;
	style?: ViewStyle;
}) {
	const c = usePalette();
	const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
		primary: { bg: c.inverseBg, fg: c.inverseText },
		accent: { bg: c.accent, fg: '#111' },
		outline: { bg: 'transparent', fg: c.text, border: c.border },
		danger: { bg: c.dangerSoft, fg: c.danger },
		ghost: { bg: 'transparent', fg: c.textMuted }
	};
	const v = palette[variant];
	const isDisabled = disabled || loading;
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={{ disabled: !!isDisabled }}
			onPress={onPress}
			disabled={isDisabled}
			style={({ pressed }) => [
				styles.button,
				{ backgroundColor: v.bg, borderColor: v.border ?? 'transparent', borderWidth: v.border ? 1 : 0 },
				isDisabled && { opacity: 0.4 },
				pressed && { transform: [{ scale: 0.97 }] },
				style
			]}
		>
			{loading ? (
				<ActivityIndicator color={v.fg} />
			) : (
				<>
					<Text style={[styles.buttonText, { color: v.fg }]}>{title}</Text>
					{icon ? <Ionicons name={icon} size={17} color={v.fg} /> : null}
				</>
			)}
		</Pressable>
	);
}

export function Field({ label, icon, prefix, error, ...props }: TextInputProps & { label?: string; icon?: IconName; prefix?: string; error?: string }) {
	const c = usePalette();
	return (
		<View style={{ gap: 6, marginBottom: space.md }}>
			{label ? <Label>{label}</Label> : null}
			<View style={[styles.field, { backgroundColor: c.surface, borderColor: error ? c.danger : c.border }, props.multiline && { alignItems: 'flex-start', paddingVertical: 12 }]}>
				{icon ? <Ionicons name={icon} size={18} color={c.textMuted} /> : null}
				{prefix ? <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{prefix}</Text> : null}
				<TextInput
					placeholderTextColor={c.textMuted}
					{...props}
					style={[{ flex: 1, color: c.text, fontSize: 15, fontWeight: '600', paddingVertical: 0 }, props.multiline && { minHeight: 70, textAlignVertical: 'top' }, props.style]}
				/>
			</View>
			{error ? <Text style={{ color: c.danger, fontSize: 12, fontWeight: '600' }}>{error}</Text> : null}
		</View>
	);
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
	const c = usePalette();
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected: !!selected }}
			style={[styles.chip, { backgroundColor: selected ? c.inverseBg : c.surface, borderColor: selected ? c.inverseBg : c.border }]}
		>
			{icon ? <Ionicons name={icon} size={14} color={selected ? c.inverseText : c.textMuted} /> : null}
			<Text style={{ color: selected ? c.inverseText : c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
		</Pressable>
	);
}

export function Segmented<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
	const c = usePalette();
	return (
		<View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: c.surfaceMuted }]}>
			{options.map((o) => (
				<Pressable
					key={o}
					onPress={() => onChange(o)}
					accessibilityRole="tab"
					accessibilityState={{ selected: value === o }}
					style={[styles.segment, value === o && { backgroundColor: c.surface, shadowOpacity: 0.08 }]}
				>
					<Text style={{ color: value === o ? c.text : c.textMuted, fontWeight: '700', fontSize: 13 }}>{o}</Text>
				</Pressable>
			))}
		</View>
	);
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' | 'success' | 'danger' | 'info' }) {
	const c = usePalette();
	const tones = {
		neutral: [c.surfaceMuted, c.textMuted],
		accent: [c.accentSoft, c.accentStrong],
		success: [c.successSoft, c.success],
		danger: [c.dangerSoft, c.danger],
		info: [c.infoSoft, c.info]
	} as const;
	const [bg, fg] = tones[tone];
	return (
		<View style={[styles.badge, { backgroundColor: bg }]}>
			<Text style={{ color: fg, fontSize: 11, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Text>
		</View>
	);
}

export function CategoryIcon({ category, size = 40 }: { category: ServiceCategory; size?: number }) {
	const color = categoryColor[category];
	return (
		<View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
			<Ionicons name={categoryIcon[category]} size={size * 0.5} color={color} />
		</View>
	);
}

export function StatTile({ label, value, icon, tone }: { label: string; value: string; icon: IconName; tone?: string }) {
	const c = usePalette();
	return (
		<Card style={{ flex: 1, padding: space.md, gap: 6 }}>
			<Ionicons name={icon} size={18} color={tone ?? c.accentStrong} />
			<Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{value}</Text>
			<Text style={{ color: c.textMuted, fontSize: 12, fontWeight: '600' }}>{label}</Text>
		</Card>
	);
}

export function InfoRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
	const c = usePalette();
	return (
		<Row style={{ paddingVertical: 8 }} gap={space.md}>
			<Ionicons name={icon} size={18} color={c.textMuted} />
			<View style={{ flex: 1 }}>
				<Text style={{ color: c.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>{label}</Text>
				<Text style={{ color: c.text, fontSize: 14, fontWeight: '600', marginTop: 2 }}>{value}</Text>
			</View>
		</Row>
	);
}

export function EmptyState({ icon, title, message, action, onAction }: { icon: IconName; title: string; message: string; action?: string; onAction?: () => void }) {
	const c = usePalette();
	return (
		<Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.sm }}>
			<View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
				<Ionicons name={icon} size={24} color={c.accentStrong} />
			</View>
			<Body bold size={16}>{title}</Body>
			<Text style={{ color: c.textMuted, textAlign: 'center', fontSize: 13, maxWidth: 260 }}>{message}</Text>
			{action ? <Button title={action} onPress={onAction} style={{ marginTop: space.sm, alignSelf: 'center', paddingHorizontal: 24 }} /> : null}
		</Card>
	);
}

export function Stepper({ steps, current }: { steps: number; current: number }) {
	const c = usePalette();
	return (
		<Row gap={6}>
			{Array.from({ length: steps }, (_, i) => (
				<View key={i} style={{ height: 6, borderRadius: 3, width: i === current ? 28 : 8, backgroundColor: i <= current ? c.accent : c.border }} />
			))}
		</Row>
	);
}

export function OtpInput({ value, onChange, length = 4, autoFocus = true }: { value: string; onChange: (v: string) => void; length?: number; autoFocus?: boolean }) {
	const c = usePalette();
	const ref = useRef<TextInputInstance>(null);
	return (
		<Pressable onPress={() => ref.current?.focus()}>
			<Row style={{ justifyContent: 'space-between' }}>
				{Array.from({ length }, (_, i) => (
					<View
						key={i}
						style={[styles.otpBox, { backgroundColor: c.surface, borderColor: i === value.length ? c.accent : c.border }]}
					>
						<Text style={{ color: c.text, fontSize: 24, fontWeight: '900' }}>{value[i] ?? ''}</Text>
					</View>
				))}
			</Row>
			<TextInput
				ref={ref}
				value={value}
				onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
				keyboardType="number-pad"
				textContentType="oneTimeCode"
				autoComplete="sms-otp"
				maxLength={length}
				autoFocus={autoFocus}
				style={styles.hiddenInput}
				accessibilityLabel="One-time code"
			/>
		</Pressable>
	);
}

export function Toggle({ value, onChange, label, description }: { value: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
	const c = usePalette();
	return (
		<Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}>
			<Row style={{ paddingVertical: 10 }} gap={space.md}>
				<View style={{ flex: 1 }}>
					<Body bold>{label}</Body>
					{description ? <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 2 }}>{description}</Text> : null}
				</View>
				<View style={[styles.track, { backgroundColor: value ? c.success : c.border }]}>
					<View style={[styles.thumb, { transform: [{ translateX: value ? 20 : 0 }] }]} />
				</View>
			</Row>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screenContent: { padding: space.lg, paddingBottom: 48, gap: space.md },
	footer: { padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
	card: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg },
	title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
	subtitle: { fontSize: 14, fontWeight: '500', lineHeight: 20, marginTop: -4 },
	section: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
	label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
	button: { minHeight: 52, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: space.lg },
	buttonText: { fontSize: 15, fontWeight: '800' },
	field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 52 },
	chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1 },
	segmented: { flexDirection: 'row', padding: 4, borderRadius: radius.md },
	segment: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
	badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
	otpBox: { width: 64, height: 64, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
	hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
	track: { width: 48, height: 28, borderRadius: 14, padding: 4 },
	thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' }
});

/** Banner for screens that are not connected to the server yet. */
export function PreviewNotice({ text = 'Changes here are saved on this phone only for now. Saving them to your Need account is coming soon.' }: { text?: string }) {
	const c = usePalette();
	return (
		<View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: radius.md, backgroundColor: c.infoSoft }}>
			<Ionicons name="information-circle-outline" size={18} color={c.info} />
			<Text style={{ flex: 1, color: c.text, fontSize: 12, fontWeight: '600', lineHeight: 17 }}>{text}</Text>
		</View>
	);
}

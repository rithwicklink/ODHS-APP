import { Alert, Platform } from 'react-native';

/** Ask yes/no. Uses the browser's confirm() on web, where Alert buttons don't work. */
export function confirmAsync(title: string, message: string, confirmText = 'OK', destructive = false): Promise<boolean> {
	if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
	return new Promise((resolve) =>
		Alert.alert(title, message, [
			{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
			{ text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) }
		], { cancelable: true, onDismiss: () => resolve(false) })
	);
}

/** Show a message. Uses alert() on web. */
export function showMessage(title: string, message: string): void {
	if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
	else Alert.alert(title, message);
}

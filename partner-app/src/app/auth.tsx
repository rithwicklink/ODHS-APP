import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

// Web: this page opens in the Google sign-in popup. It hands the ?code= back to
// the app window (partnerApi.signInWithGoogle) and closes the popup.
WebBrowser.maybeCompleteAuthSession();

/** Where Google sign-in returns to. The sign-in itself is finished by the login screen. */
export default function AuthReturn() {
	// "/" is the home screen of whichever group is allowed: sign-in, status, or the workspace
	return <Redirect href="/" />;
}

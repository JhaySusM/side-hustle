import { Capacitor } from "@capacitor/core";
import { SocialLogin } from "@capgo/capacitor-social-login";

// Same Web OAuth client ID the server already verifies ID tokens against
// (see GOOGLE_CLIENT_ID in src/app/api/auth/google/native/route.js).
const GOOGLE_WEB_CLIENT_ID = "398942778063-5ip0ljv19h2etqalnuo0pgdsqdvkvri7.apps.googleusercontent.com";

let googleInitialized = false;

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

// Google refuses to complete OAuth inside an embedded WebView, so the
// Capacitor app signs in with Android's Credential Manager instead of the
// web redirect flow. This plugin replaced an earlier one built on Google's
// legacy GoogleSignInClient SDK, which kept failing with DEVELOPER_ERROR (10)
// even with correct Cloud Console setup — a known dead end with that
// deprecated API on Google's current infrastructure.
export async function nativeGoogleSignIn() {
  if (!googleInitialized) {
    await SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID } });
    googleInitialized = true;
  }
  // No custom scopes: email/profile/name already come from the ID token's
  // standard OIDC claims. Requesting extra scopes routes through a separate
  // Google Authorization flow that requires wiring MainActivity manually,
  // which we don't need here.
  const { result } = await SocialLogin.login({
    provider: "google",
    options: {},
  });
  return result.idToken;
}

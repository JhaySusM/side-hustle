import { Capacitor } from "@capacitor/core";
import { GoogleAuth } from "@southdevs/capacitor-google-auth";

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

// Google refuses to complete OAuth inside an embedded WebView, so the
// Capacitor app can't reuse the web /api/auth/google redirect flow. Instead
// it uses Google's native Android Sign-In SDK, which shows the real
// on-device account picker and returns an ID token we verify server-side.
export async function nativeGoogleSignIn() {
  // initialize() builds the native GoogleSignInClient from capacitor.config.json;
  // signIn() rejects immediately if it hasn't been called first, so we call it
  // (idempotent, no network I/O) right before every sign-in attempt.
  await GoogleAuth.initialize();
  const result = await GoogleAuth.signIn();
  return result.authentication.idToken;
}

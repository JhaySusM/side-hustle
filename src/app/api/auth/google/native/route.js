import jwt from "jsonwebtoken";
import { findOrCreateOAuthUser } from "@/lib/oauth-users";
import { ensureUserReferralCode } from "@/lib/referrals";
import { creditReferralSignup } from "@/lib/rewards";
import { toSafeUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "batjee-secret";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

// The Capacitor app signs in with Google's native Android SDK (see
// src/lib/native-auth.js) instead of the web redirect flow, since Google
// refuses to complete OAuth inside an embedded WebView. It hands us an ID
// token instead of a code; we verify it the same way any Google Sign-In
// button would, then issue the same session cookie as the web flow.
async function verifyGoogleIdToken(idToken) {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  if (!res.ok) {
    throw new Error("Invalid Google ID token");
  }
  const data = await res.json();

  if (data.aud !== GOOGLE_CLIENT_ID) {
    throw new Error("ID token audience mismatch");
  }

  return {
    id: data.sub,
    email: data.email,
    emailVerified: data.email_verified === true || data.email_verified === "true",
    name: data.name || "",
  };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const idToken = body?.idToken;
  if (!idToken || typeof idToken !== "string") {
    return Response.json({ error: "Missing idToken" }, { status: 400 });
  }

  try {
    const googleUser = await verifyGoogleIdToken(idToken);

    if (!googleUser.emailVerified) {
      return Response.json({ error: "google_email_unverified" }, { status: 403 });
    }

    let user = await findOrCreateOAuthUser({
      provider: "google",
      providerId: googleUser.id,
      email: googleUser.email,
      name: googleUser.name,
      inviteCode: typeof body.referralCode === "string" ? body.referralCode : null,
    });
    user = await ensureUserReferralCode(user);
    try {
      await creditReferralSignup(user.id);
    } catch (rewardError) {
      console.error("Failed to credit referral signup", rewardError);
    }
    await logActivity(prisma, {
      userId: user.id,
      action: "login",
      category: "account",
      status: "success",
      detail: "Logged in via Google (native)",
      request,
      metadata: { method: "google" },
    });

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });

    const headers = new Headers({ "Content-Type": "application/json" });
    headers.append("Set-Cookie", `batjee_token=${token}; HttpOnly; Path=/; Max-Age=604800; SameSite=Strict`);

    return new Response(JSON.stringify({ user: toSafeUser(user) }), { status: 200, headers });
  } catch (err) {
    // TODO: once native Google sign-in is confirmed working end to end,
    // collapse this back to a generic "google_failed" without err.message.
    return Response.json({ error: `google_failed: ${err?.message || "unknown"}` }, { status: 401 });
  }
}

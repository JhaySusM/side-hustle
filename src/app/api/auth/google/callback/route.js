import jwt from "jsonwebtoken";
import { exchangeGoogleCode, fetchGoogleUser } from "@/lib/oauth-google";
import { findOrCreateOAuthUser } from "@/lib/oauth-users";
import { ensureUserReferralCode } from "@/lib/referrals";
import { creditReferralSignup } from "@/lib/rewards";
import { toSafeUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";

const JWT_SECRET = process.env.JWT_SECRET || "batjee-secret";
const CLEAR_STATE_COOKIE = "oauth_state=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax";

function failureRedirect(publicOrigin, reason) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${publicOrigin}/?authError=${reason}`,
      "Set-Cookie": CLEAR_STATE_COOKIE,
    },
  });
}

const CLEAR_REF_COOKIE = "oauth_ref=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax";

export async function GET(request) {
  const origin = request.nextUrl.origin;
  // Behind Railway's proxy, request.nextUrl.origin resolves to the
  // container's own bind address rather than the public domain (see
  // googleRedirectUri in oauth-google.js) — redirects back to the app itself
  // must use the same APP_URL override, or the browser ends up at
  // http://localhost:<port> instead of the real site.
  const publicOrigin = process.env.APP_URL || origin;
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  const cookieHeader = request.headers.get("cookie") || "";
  const stateMatch = cookieHeader.match(/(?:^|; )oauth_state=([^;]+)/);
  const expectedState = stateMatch ? decodeURIComponent(stateMatch[1]) : null;
  const refMatch = cookieHeader.match(/(?:^|; )oauth_ref=([^;]+)/);

  if (!code || !state || !expectedState || state !== expectedState) {
    return failureRedirect(publicOrigin, "google_failed");
  }

  try {
    const accessToken = await exchangeGoogleCode(code, origin);
    const googleUser = await fetchGoogleUser(accessToken);

    if (!googleUser.emailVerified) {
      return failureRedirect(publicOrigin, "google_email_unverified");
    }

    let user = await findOrCreateOAuthUser({
      provider: "google",
      providerId: googleUser.id,
      email: googleUser.email,
      name: googleUser.name,
      inviteCode: refMatch ? decodeURIComponent(refMatch[1]) : null,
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
      detail: "Logged in via Google",
      request,
      metadata: { method: "google" },
    });

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });

    const headers = new Headers({ Location: `${publicOrigin}/dashboard` });
    headers.append("Set-Cookie", `batjee_token=${token}; HttpOnly; Path=/; Max-Age=604800; SameSite=Strict`);
    headers.append("Set-Cookie", CLEAR_STATE_COOKIE);
    headers.append("Set-Cookie", CLEAR_REF_COOKIE);

    return new Response(null, { status: 302, headers });
  } catch {
    return failureRedirect(publicOrigin, "google_failed");
  }
}

import jwt from "jsonwebtoken";
import { exchangeFacebookCode, fetchFacebookUser } from "@/lib/oauth-facebook";
import { findOrCreateOAuthUser } from "@/lib/oauth-users";
import { ensureUserReferralCode } from "@/lib/referrals";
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

export async function GET(request) {
  const origin = request.nextUrl.origin;
  // Same Railway-proxy origin issue as the Google callback (see
  // googleRedirectUri in oauth-google.js): redirects back to the app itself
  // must use APP_URL, or the browser ends up at http://localhost:<port>.
  const publicOrigin = process.env.APP_URL || origin;
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  const cookieHeader = request.headers.get("cookie") || "";
  const stateMatch = cookieHeader.match(/(?:^|; )oauth_state=([^;]+)/);
  const expectedState = stateMatch ? decodeURIComponent(stateMatch[1]) : null;

  if (!code || !state || !expectedState || state !== expectedState) {
    return failureRedirect(publicOrigin, "facebook_failed");
  }

  try {
    const accessToken = await exchangeFacebookCode(code, origin);
    const fbUser = await fetchFacebookUser(accessToken);

    if (!fbUser.email) {
      return failureRedirect(publicOrigin, "facebook_email_missing");
    }

    let user = await findOrCreateOAuthUser({
      provider: "facebook",
      providerId: fbUser.id,
      email: fbUser.email,
      name: fbUser.name,
    });
    user = await ensureUserReferralCode(user);
    await logActivity(prisma, {
      userId: user.id,
      action: "login",
      category: "account",
      status: "success",
      detail: "Logged in via Facebook",
      request,
      metadata: { method: "facebook" },
    });

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });

    const headers = new Headers({ Location: `${publicOrigin}/dashboard` });
    headers.append("Set-Cookie", `batjee_token=${token}; HttpOnly; Path=/; Max-Age=604800; SameSite=Strict`);
    headers.append("Set-Cookie", CLEAR_STATE_COOKIE);

    return new Response(null, { status: 302, headers });
  } catch {
    return failureRedirect(publicOrigin, "facebook_failed");
  }
}

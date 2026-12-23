import crypto from "crypto";
import { buildGoogleAuthUrl } from "@/lib/oauth-google";
import { normalizeReferralCode } from "@/lib/referrals";

export async function GET(request) {
  const origin = request.nextUrl.origin;
  const state = crypto.randomBytes(16).toString("hex");
  const url = buildGoogleAuthUrl(origin, state);

  const headers = new Headers({ Location: url });
  headers.append("Set-Cookie", `oauth_state=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax`);

  const referralCode = normalizeReferralCode(request.nextUrl.searchParams.get("ref"));
  if (referralCode) {
    headers.append("Set-Cookie", `oauth_ref=${referralCode}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax`);
  }

  return new Response(null, { status: 302, headers });
}

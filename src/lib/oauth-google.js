const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

export function googleRedirectUri(origin) {
  // Behind Railway's proxy, request.nextUrl.origin resolves to the
  // container's own bind address rather than the public domain. APP_URL
  // overrides it with the real public origin; origin is only used as a
  // fallback for local dev where APP_URL isn't set.
  return `${process.env.APP_URL || origin}/api/auth/google/callback`;
}

export function buildGoogleAuthUrl(origin, state) {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(code, origin) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error("Failed to exchange Google authorization code");
  }
  const data = await res.json();
  return data.access_token;
}

export async function fetchGoogleUser(accessToken) {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error("Failed to fetch Google user profile");
  }
  const data = await res.json();
  return {
    id: data.sub,
    email: data.email,
    emailVerified: data.email_verified === true || data.email_verified === "true",
    name: data.name || "",
  };
}

import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      new URL(`/?oauth_error=${encodeURIComponent(error)}`, url.origin)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL("/?oauth_error=missing_code", url.origin)
    );
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.YOUTUBE_REDIRECT_URI?.trim();

  if (!clientId || !clientSecret || !redirectUri) {
    return NextResponse.redirect(
      new URL("/?oauth_error=missing_server_env", url.origin)
    );
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    const errBody = await tokenRes.text();
    return NextResponse.redirect(
      new URL(`/?oauth_error=${encodeURIComponent(errBody.slice(0, 120))}`, url.origin)
    );
  }

  const tokens = (await tokenRes.json()) as {
    refresh_token?: string;
    access_token?: string;
  };

  if (!tokens.refresh_token) {
    return NextResponse.redirect(
      new URL(
        "/?oauth_error=no_refresh_token_returned_revoke_app_and_retry",
        url.origin
      )
    );
  }

  // Return a clean HTML page showing the refresh token once so the user can copy it into GitHub Secrets
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>YouTube OAuth Connected</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #09090b; color: #fafafa; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 640px; width: 100%; background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 24px; }
    code { display: block; background: #09090b; border: 1px solid #3f3f46; padding: 12px; border-radius: 8px; word-break: break-all; margin: 16px 0; color: #4ade80; font-size: 13px; }
    a { color: #facc15; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h2>YouTube Channel Connected</h2>
    <p>Copy this <strong>YOUTUBE_REFRESH_TOKEN</strong> and save it in your <strong>GitHub Repository Secrets</strong> (and <code>.env.local</code> for local testing):</p>
    <code>${tokens.refresh_token}</code>
    <p><a href="/">Back to MR-Crazee Auditor Studio &rarr;</a></p>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

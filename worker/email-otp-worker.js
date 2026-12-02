/**
 * Little Town Clothing — Cloudflare Worker for Email OTP (Brevo Free Tier)
 * Zero Node.js required. Deploy on Cloudflare Workers (Free Tier).
 *
 * Required Environment Secrets (Cloudflare Dashboard -> Settings -> Variables):
 *   1. BREVO_API_KEY   -> Your Brevo API v3 key (300 free emails/day; works with a verified Gmail)
 *   2. SENDER_EMAIL    -> Your verified Gmail / sender address in Brevo (e.g. "upekshi12@gmail.com")
 *   3. OTP_SECRET      -> Any random secret string (e.g. "lt-secret-987654")
 *   4. SENDER_NAME     -> (Optional) Defaults to "Little Town Clothing"
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
  });
}

async function signHmac(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);
    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON' }, 400);
    }

    const email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ error: 'Invalid email address' }, 400);
    }

    const secret = env.OTP_SECRET || 'little-town-default-secret';

    // 1. SEND OTP
    if (url.pathname.endsWith('/send-otp')) {
      if (!env.BREVO_API_KEY || !env.SENDER_EMAIL) {
        return jsonResponse({ error: 'Email service is not configured on worker' }, 500);
      }

      const otp = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
      const signature = await signHmac(secret, `${email}:${otp}:${expiresAt}`);

      const senderName = env.SENDER_NAME || 'Little Town Clothing';
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': env.BREVO_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          sender: { name: senderName, email: env.SENDER_EMAIL },
          to: [{ email }],
          subject: `${otp} is your Little Town verification code`,
          htmlContent: `
            <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FAF6F2;border-radius:16px;color:#2B2623;">
              <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#D9776C;font-weight:bold;margin:0 0 8px;">Little Town Clothing</p>
              <h2 style="margin:0 0 12px;font-size:20px;">Verify your email to sign in</h2>
              <p style="font-size:14px;line-height:1.5;color:#6E625B;margin:0 0 20px;">Use the 6-digit code below to complete your sign-in. This code expires in <strong>5 minutes</strong>.</p>
              <div style="background:#FFFFFF;border:1px solid #EEDAD3;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:bold;letter-spacing:8px;color:#2B2623;">
                ${otp}
              </div>
              <p style="font-size:12px;color:#8C7E75;margin:18px 0 0;">If you didn't request this code, you can safely ignore this email.</p>
            </div>
          `
        })
      });

      const brevoData = await brevoRes.json().catch(() => ({}));
      if (!brevoRes.ok) {
        return jsonResponse({ error: brevoData.message || 'Email API error' }, 502);
      }

      return jsonResponse({
        ok: true,
        email,
        token: `${expiresAt}.${signature}`
      });
    }

    // 2. VERIFY OTP
    if (url.pathname.endsWith('/verify-otp')) {
      const otp = String(body.otp || '').trim();
      const token = String(body.token || '');
      const [expiresAtStr, signature] = token.split('.');
      const expiresAt = Number(expiresAtStr);

      if (!otp || !expiresAt || !signature) {
        return jsonResponse({ error: 'Missing OTP or token' }, 400);
      }
      if (Date.now() > expiresAt) {
        return jsonResponse({ error: 'OTP expired. Please request a new one.' }, 400);
      }

      const expectedSig = await signHmac(secret, `${email}:${otp}:${expiresAt}`);
      if (expectedSig !== signature) {
        return jsonResponse({ error: 'Incorrect OTP code' }, 400);
      }

      return jsonResponse({ ok: true, verified: true, email });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  }
};

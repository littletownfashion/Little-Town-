/**
 * Little Town Clothing — Cloudflare Worker for WhatsApp OTP
 * Zero Node.js required. Deploy on Cloudflare Workers (Free Tier).
 *
 * Required Environment Secrets (Cloudflare Dashboard -> Settings -> Variables):
 *   1. WHATSAPP_TOKEN        -> Meta WhatsApp Cloud API permanent/temporary access token
 *   2. WHATSAPP_PHONE_ID     -> Meta WhatsApp Phone Number ID
 *   3. OTP_SECRET            -> Any random secret string (e.g. "lt-secret-987654")
 *   4. WHATSAPP_TEMPLATE     -> (Optional) Approved template name; defaults to "hello_world" or text message
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS }
  });
}

function formatSriLankaPhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = '94' + digits.slice(1);
  if (!digits.startsWith('94') && digits.length === 9) digits = '94' + digits;
  return digits;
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

    const url = new URL(request.url);

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '')) {
      return jsonResponse({
        ok: true,
        service: 'Little Town Clothing API',
        endpoints: ['GET /hearts', 'POST /hearts', 'POST /send-otp', 'POST /verify-otp']
      });
    }

    // GLOBAL HEARTS (GET & POST /hearts) — requires KV binding named HEARTS_KV
    if (url.pathname.endsWith('/hearts')) {
      const kv = env.HEARTS_KV;
      if (!kv) {
        return jsonResponse({ hearts: {}, note: 'Bind HEARTS_KV in Cloudflare Worker Settings' });
      }
      let hearts = {};
      try {
        hearts = JSON.parse((await kv.get('global_hearts')) || '{}');
      } catch {
        hearts = {};
      }
      if (request.method === 'GET') {
        return jsonResponse({ ok: true, hearts });
      }
      if (request.method === 'POST') {
        let body = {};
        try {
          body = await request.json();
        } catch {
          return jsonResponse({ error: 'Invalid JSON' }, 400);
        }
        const id = String(body.id || '').trim();
        const delta = Number(body.delta || 0);
        if (!id || (delta !== 1 && delta !== -1)) {
          return jsonResponse({ error: 'Invalid id or delta' }, 400);
        }
        hearts[id] = Math.max(0, Number(hearts[id] || 0) + delta);
        await kv.put('global_hearts', JSON.stringify(hearts));
        return jsonResponse({ ok: true, hearts });
      }
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON' }, 400);
    }

    const phone = formatSriLankaPhone(body.phone);
    if (phone.length < 11) {
      return jsonResponse({ error: 'Invalid WhatsApp number' }, 400);
    }

    const secret = env.OTP_SECRET || 'little-town-default-secret';

    // 1. SEND OTP
    if (url.pathname.endsWith('/send-otp')) {
      const otp = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
      const signature = await signHmac(secret, `${phone}:${otp}:${expiresAt}`);

      const waEndpoint = `https://graph.facebook.com/v20.0/${env.WHATSAPP_PHONE_ID}/messages`;
      const waPayload = env.WHATSAPP_TEMPLATE
        ? {
            messaging_product: 'whatsapp',
            to: phone,
            type: 'template',
            template: {
              name: env.WHATSAPP_TEMPLATE,
              language: { code: 'en' },
              components: [
                { type: 'body', parameters: [{ type: 'text', text: otp }] },
                { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] }
              ]
            }
          }
        : {
            messaging_product: 'whatsapp',
            to: phone,
            type: 'text',
            text: {
              body: `✨ *Little Town Clothing*\nYour verification OTP is: *${otp}*\nValid for 5 minutes. Do not share this code.`
            }
          };

      const waRes = await fetch(waEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(waPayload)
      });

      const waData = await waRes.json();
      if (!waRes.ok) {
        return jsonResponse({ error: waData.error?.message || 'WhatsApp API error' }, 502);
      }

      return jsonResponse({
        ok: true,
        phone,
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

      const expectedSig = await signHmac(secret, `${phone}:${otp}:${expiresAt}`);
      if (expectedSig !== signature) {
        return jsonResponse({ error: 'Incorrect OTP code' }, 400);
      }

      return jsonResponse({ ok: true, verified: true, phone });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  }
};

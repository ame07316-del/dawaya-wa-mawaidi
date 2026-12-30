const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SESSION_SECONDS = 7 * 24 * 60 * 60;

const b64 = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
const json = value => JSON.parse(decoder.decode(b64(value)));
const encode = value => {
  const bytes = typeof value === "string" ? encoder.encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

export async function verifyGoogleToken(token, clientId) {
  const [h, p, sig] = token.split(".");
  if (!h || !p || !sig) throw Error("bad token");
  const head = json(h), pay = json(p);
  const expires = Number(pay.exp);
  if (head.alg !== "RS256" || pay.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(pay.iss) || !Number.isFinite(expires) || expires * 1000 <= Date.now() || typeof pay.sub !== "string" || !pay.sub) throw Error("invalid token");
  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!response.ok) throw Error("jwks unavailable");
  const jwks = await response.json();
  const jwk = jwks.keys.find(k => k.kid === head.kid);
  if (!jwk) throw Error("unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(sig), encoder.encode(h + "." + p));
  if (!ok) throw Error("bad signature");
  return pay;
}

async function hmacKey(secret, usage) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}
async function sign(value, secret) {
  const key = await hmacKey(secret, "sign");
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return encode(new Uint8Array(signature));
}
async function verifySignature(value, signature, secret) {
  try {
    const key = await hmacKey(secret, "verify");
    return await crypto.subtle.verify("HMAC", key, b64(signature), encoder.encode(value));
  } catch { return false; }
}

export async function createSessionCookie(payload, secret) {
  if (!secret) return "";
  const data = { ...payload, exp: Date.now() + SESSION_SECONDS * 1000 };
  const encoded = encode(JSON.stringify(data));
  const signature = await sign(encoded, secret);
  return `dawaya_session=${encoded}.${signature}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_SECONDS}`;
}

export async function readSession(cookieHeader = "", secret) {
  if (!secret) return null;
  const match = cookieHeader.match(/(?:^|;\s*)dawaya_session=([^;]+)/);
  if (!match) return null;
  const [payload, signature] = match[1].split(".");
  if (!payload || !signature || !(await verifySignature(payload, signature, secret))) return null;
  try {
    const data = json(payload);
    const expires = Number(data.exp);
    if (typeof data.sub !== "string" || !data.sub || !Number.isFinite(expires) || expires <= Date.now()) return null;
    return data;
  } catch { return null; }
}

let ensured = false;
async function ensure(db) {
  if (ensured) return;
  for (const sql of ["ALTER TABLE users ADD COLUMN google_sub TEXT", "ALTER TABLE users ADD COLUMN email TEXT", "ALTER TABLE users ADD COLUMN picture TEXT", "CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub ON users(google_sub)"]) {
    try { await db.prepare(sql).run(); } catch { /* columns may already exist */ }
  }
  ensured = true;
}

export async function onRequestPost({ request, env }) {
  if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) return Response.json({ error: "الخدمة غير متاحة مؤقتًا" }, { status: 503 });
  if (!env.DB) return Response.json({ error: "الخدمة غير متاحة مؤقتًا" }, { status: 503 });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "طلب غير صالح" }, { status: 400 }); }
  const { credential } = body || {};
  if (!credential) return Response.json({ error: "credential" }, { status: 400 });
  
  let payload;
  try { payload = await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID); }
  catch { return Response.json({ error: "تعذر التحقق من حساب Google" }, { status: 401 }); }
  if (payload.email && payload.email_verified !== true && payload.email_verified !== "true") return Response.json({ error: "بريد Google غير مؤكد" }, { status: 401 });

  const id = "google:" + payload.sub;
  const user = { id, name: payload.name || payload.email || "مستخدم Google", email: payload.email || "", picture: payload.picture || "", role: "elder" };
  try {
    await ensure(env.DB);
    await env.DB.prepare(`INSERT INTO users(id,name,role,google_sub,email,picture) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,email=excluded.email,picture=excluded.picture`)
      .bind(id, user.name, "elder", payload.sub, payload.email || null, payload.picture || null).run();
    const existing = await env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(id).first();
    if (["elder", "son"].includes(existing?.role)) user.role = existing.role;
  } catch { return Response.json({ error: "تعذر حفظ حساب Google" }, { status: 500 }); }

  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  headers["set-cookie"] = await createSessionCookie({ sub: id, name: user.name, email: user.email, picture: user.picture, role: user.role }, env.SESSION_SECRET);
  return new Response(JSON.stringify({ user }), { headers });
}

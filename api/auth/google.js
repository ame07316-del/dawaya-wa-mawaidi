const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SESSION_SECONDS = 30 * 24 * 60 * 60;

function toB64u(value) {
  const bytes = typeof value === "string" ? encoder.encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64u(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}
async function hmacKey(secret, usage) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}
async function sign(value, secret) {
  const key = await hmacKey(secret, "sign");
  return toB64u(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
async function verifySignature(value, signature, secret) {
  try {
    const key = await hmacKey(secret, "verify");
    return await crypto.subtle.verify("HMAC", key, fromB64u(signature), encoder.encode(value));
  } catch { return false; }
}

export async function createSessionCookie(payload, secret) {
  if (!secret) return "";
  const data = { ...payload, exp: Date.now() + SESSION_SECONDS * 1000 };
  const encoded = toB64u(JSON.stringify(data));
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
    const data = JSON.parse(decoder.decode(fromB64u(payload)));
    const expires = Number(data.exp);
    if (typeof data.sub !== "string" || !data.sub || !Number.isFinite(expires) || expires <= Date.now()) return null;
    return data;
  } catch { return null; }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: "GOOGLE_CLIENT_ID غير مضبوط" });
  try {
    const { credential, role = "elder" } = req.body || {};
    if (!credential) return res.status(400).json({ error: "credential" });
    if (!["elder", "son"].includes(role)) return res.status(400).json({ error: "نوع حساب غير صحيح" });

    const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
    const j = await r.json();
    const validIss = ["accounts.google.com", "https://accounts.google.com"].includes(j.iss);
    const notExpired = Number(j.exp) * 1000 > Date.now();
    const emailOk = !j.email || j.email_verified === true || j.email_verified === "true";

    if (!r.ok || j.aud !== process.env.GOOGLE_CLIENT_ID || !validIss || !notExpired || !j.sub) {
      return res.status(401).json({ error: "تعذر التحقق من حساب Google" });
    }
    if (!emailOk) return res.status(401).json({ error: "بريد Google غير مؤكد" });

    const user = {
      id: "google:" + j.sub,
      name: j.name || j.email || "مستخدم Google",
      email: j.email || "",
      picture: j.picture || "",
      role
    };
    if (process.env.SESSION_SECRET) {
      res.setHeader("Set-Cookie", await createSessionCookie({ sub: user.id, name: user.name, email: user.email, picture: user.picture, role: user.role }, process.env.SESSION_SECRET));
    }
    return res.status(200).json({ user });
  } catch {
    return res.status(500).json({ error: "server" });
  }
}

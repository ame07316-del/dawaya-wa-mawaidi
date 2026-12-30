import { rateLimit, clientIp, originOk, text } from "../../vendor/security-lib.js";
// واجهة مزامنة اختيارية لجدول الالتزام والتنبيهات والروابط في Cloudflare D1
const fromB64uBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const fromB64u = s => JSON.parse(new TextDecoder().decode(fromB64uBytes(s)));

async function verifySession(request, secret) {
  if (!secret) return null;
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)dawaya_session=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, fromB64uBytes(sig), new TextEncoder().encode(payload));
    if (!ok) return null;
    const data = fromB64u(payload);
    if (!data.sub || Number(data.exp) < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return Response.json({ error: "الخدمة غير متاحة مؤقتًا" }, { status: 503 });
  const session = await verifySession(request, env.SESSION_SECRET);
  if (!session) return Response.json({ error: "غير مصرح" }, { status: 401 });

  const elderId = session.sub;
  const [adherence, notifications, links] = await Promise.all([
    env.DB.prepare("SELECT id, medication_id, day, taken FROM adherence WHERE elder_id = ? ORDER BY day DESC LIMIT 30").bind(elderId).all(),
    env.DB.prepare("SELECT id, message, created_at FROM notifications WHERE elder_id = ? ORDER BY created_at DESC LIMIT 20").bind(elderId).all(),
    env.DB.prepare("SELECT id, elder_id, son_id, approved FROM links WHERE elder_id = ? OR son_id = ?").bind(elderId, elderId).all()
  ]);

  return Response.json({
    adherence: adherence.results || [],
    notifications: notifications.results || [],
    links: links.results || []
  });
}

export async function onRequestPost({ request, env }) {
  if (!originOk(request.url, request.headers.get("origin"))) return Response.json({ error: "طلب غير مسموح" }, { status: 403 });
  const rl = rateLimit(`sync:${clientIp(request.headers)}`, 60, 3600e3);
  if (!rl.ok) return Response.json({ error: "محاولات كتير" }, { status: 429 });
  if (!env.DB) return Response.json({ error: "الخدمة غير متاحة مؤقتًا" }, { status: 503 });
  const session = await verifySession(request, env.SESSION_SECRET);
  if (!session) return Response.json({ error: "غير مصرح" }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "طلب غير صالح" }, { status: 400 }); }

  const type = body.type;
  const id = crypto.randomUUID();
  const elderId = session.sub;

  if (type === "adherence") {
    const day = String(body.day || new Date().toISOString().slice(0, 10));
    const taken = body.taken ? 1 : 0;
    await env.DB.prepare("INSERT INTO adherence(id, elder_id, medication_id, day, taken) VALUES(?, ?, ?, ?, ?)")
      .bind(id, elderId, body.medication_id ? text(body.medication_id, 128) : null, day, taken).run();
    return Response.json({ ok: true, id });
  }

  if (type === "notification") {
    const message = text(body.message, 500);
    if (!message) return Response.json({ error: "الرسالة فارغة" }, { status: 400 });
    await env.DB.prepare("INSERT INTO notifications(id, elder_id, message) VALUES(?, ?, ?)")
      .bind(id, elderId, message).run();
    return Response.json({ ok: true, id });
  }

  if (type === "link") {
    const sonId = text(body.son_id, 128);
    if (!sonId) return Response.json({ error: "son_id مطلوب" }, { status: 400 });
    await env.DB.prepare("INSERT INTO links(id, elder_id, son_id, approved) VALUES(?, ?, ?, 0)")
      .bind(id, elderId, sonId).run();
    return Response.json({ ok: true, id });
  }

  return Response.json({ error: "نوع العملية غير مدعوم" }, { status: 400 });
}

import { verifyGoogleToken, readSession } from "../auth/google.js";

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400); }
  const confirmation = String(body?.confirmation || "").trim();
  if (confirmation !== "حذف") return json({ error: "اكتب «حذف» لتأكيد الحذف" }, 400);

  const credential = String(body?.credential || "");
  let userId;
  let googleSub;
  if (credential) {
    if (!env.GOOGLE_CLIENT_ID) return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503);
    let payload;
    try { payload = await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID); }
    catch { return json({ error: "تعذر التحقق من حساب Google" }, 401); }
    if (payload.email && payload.email_verified !== true && payload.email_verified !== "true") {
      return json({ error: "بريد Google غير مؤكد" }, 401);
    }
    userId = "google:" + payload.sub;
    googleSub = payload.sub;
  } else {
    const session = await readSession(request.headers.get("cookie") || "", env.SESSION_SECRET);
    if (!session?.sub) return json({ error: "تحقق من حساب Google أولًا" }, 401);
    userId = session.sub;
    googleSub = userId.startsWith("google:") ? userId.slice(7) : userId;
  }

  let user;
  try {
    user = await env.DB.prepare("SELECT id FROM users WHERE id = ? OR google_sub = ?").bind(userId, googleSub).first();
    const id = user?.id || userId;
    // D1 batch runs these statements as one transaction, so related data is not left half-deleted.
    for (const sql of [
      "CREATE TABLE IF NOT EXISTS family_links (code_hash TEXT PRIMARY KEY, owner_hash TEXT, snapshot TEXT, expires_at TEXT, updated_at TEXT)",
      "CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT DEFAULT '')",
      "CREATE TABLE IF NOT EXISTS fcm_tokens (token TEXT PRIMARY KEY, user_id TEXT DEFAULT '')",
      "ALTER TABLE family_links ADD COLUMN owner_user_id TEXT"
    ]) { try { await env.DB.prepare(sql).run(); } catch {} }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM family_links WHERE owner_user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM push_subs WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM fcm_tokens WHERE user_id = ?").bind(id),
      env.DB.prepare("DELETE FROM links WHERE elder_id = ? OR son_id = ?").bind(id, id),
      env.DB.prepare("DELETE FROM adherence WHERE elder_id = ?").bind(id),
      env.DB.prepare("DELETE FROM notifications WHERE elder_id = ?").bind(id),
      env.DB.prepare("DELETE FROM appointments WHERE elder_id = ?").bind(id),
      env.DB.prepare("DELETE FROM medications WHERE elder_id = ?").bind(id),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id)
    ]);
  } catch {
    return json({ error: "تعذر حذف البيانات من الداتابيس" }, 500);
  }

  return json({ ok: true, deleted: Boolean(user) }, 200, {
    "set-cookie": "dawaya_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
  });
}

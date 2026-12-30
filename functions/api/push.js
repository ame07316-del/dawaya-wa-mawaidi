import { rateLimit, clientIp, originOk, cleanSchedule, sha256, randomSecret, secretMatches, allowedPushEndpoint } from "../../vendor/security-lib.js";
// واجهة الإشعارات في Cloudflare Pages (Firebase FCM + Web Push).
import { readSession } from "./auth/google.js";
import { ensurePushTables, getVapidKeys, dispatchDue, ackDose } from "../../vendor/push-lib.js";
import { ensureFcmTables, getFirebasePublicConfig, parseServiceAccount, dispatchFcmDue, ackFcmDose } from "../../vendor/fcm-lib.js";

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503);
  const fcm = getFirebasePublicConfig(env);
  try {
    const keys = await getVapidKeys(env.DB);
    return json({ publicKey: keys.publicKey, fcm });
  } catch {
    if (fcm.configured) return json({ publicKey: "", fcm });
    return json({ error: "تعذر تجهيز مفتاح التنبيهات" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400); }

  const action = String(body.action || "");
  if (action !== "dispatch") {
    if (!originOk(request.url, request.headers.get("origin"))) return json({ error: "طلب غير مسموح" }, 403);
    const rl = rateLimit(`push:${clientIp(request.headers)}`, 60, 3600e3);
    if (!rl.ok) return json({ error: "محاولات كتير" }, 429);
    if (JSON.stringify(body).length > 30000) return json({ error: "طلب كبير" }, 413);
  }
  await ensurePushTables(env.DB);
  await ensureFcmTables(env.DB);
  for (const sql of ["ALTER TABLE push_subs ADD COLUMN owner_hash TEXT", "ALTER TABLE fcm_tokens ADD COLUMN owner_hash TEXT"]) { try { await env.DB.prepare(sql).run(); } catch {} }

  if (action === "fcm_subscribe" || action === "fcm_sync") {
    const token = String(body.token || "").trim();
    if (!token || token.length < 20) {
      return json({ error: "رمز الجهاز (Device Token) غير صالح" }, 400);
    }
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = (await readSession(request.headers.get("cookie") || "", env.SESSION_SECRET))?.sub || "";
    const schedule = cleanSchedule(body.schedule);
    const scheduleJson = JSON.stringify(schedule);

    const existingFcm = await env.DB.prepare("SELECT owner_hash FROM fcm_tokens WHERE token = ?").bind(token).first();
    let deviceSecret = String(body.deviceSecret || "");
    if (existingFcm?.owner_hash && !(await secretMatches(deviceSecret, existingFcm.owner_hash))) return json({ error: "غير مصرح" }, 403);
    if (!existingFcm?.owner_hash && action === "fcm_sync") return json({ error: "اشترك أولًا" }, 403);
    if (!deviceSecret) deviceSecret = randomSecret();
    const ownerHash = await sha256(deviceSecret);
    if (action === "fcm_subscribe") {
      await env.DB.prepare(
        `INSERT INTO fcm_tokens (token, user_id, tz, schedule, updated_at, owner_hash)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
         ON CONFLICT(token) DO UPDATE SET
           user_id = excluded.user_id, tz = excluded.tz, schedule = excluded.schedule,
           owner_hash = excluded.owner_hash, updated_at = CURRENT_TIMESTAMP`
      ).bind(token, userId, tz, scheduleJson, ownerHash).run();
      return json({ ok: true, deviceSecret });
    }

    await env.DB.prepare(`UPDATE fcm_tokens SET user_id = ?, tz = ?, schedule = ?, owner_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE token = ?`).bind(userId, tz, scheduleJson, ownerHash, token).run();
    return json({ ok: true });
  }

  if (action === "fcm_unsubscribe") {
    const token = String(body.token || "").trim();
    const row = token ? await env.DB.prepare("SELECT owner_hash FROM fcm_tokens WHERE token = ?").bind(token).first() : null;
    if (row?.owner_hash && !(await secretMatches(String(body.deviceSecret || ""), row.owner_hash))) return json({ error: "غير مصرح" }, 403);
    if (token) {
      await env.DB.prepare("DELETE FROM fcm_tokens WHERE token = ?").bind(token).run();
    }
    return json({ ok: true });
  }

  if (action === "fcm_ack") {
    const token = String(body.token || "").trim();
    const key = String(body.key || "").trim();
    if (!token || !key) return json({ error: "طلب ناقص" }, 400);
    const row = await env.DB.prepare("SELECT owner_hash FROM fcm_tokens WHERE token = ?").bind(token).first();
    if (!row?.owner_hash || !(await secretMatches(String(body.deviceSecret || ""), row.owner_hash))) return json({ error: "غير مصرح" }, 403);
    try {
      const result = await ackFcmDose(env.DB, token, key);
      return json({ ok: true, ...result });
    } catch {
      return json({ error: "تعذر تأكيد الجرعة" }, 500);
    }
  }

  if (action === "subscribe" || action === "sync") {
    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || body.endpoint || "").trim();
    if (!endpoint || !allowedPushEndpoint(endpoint)) {
      return json({ error: "رابط الاشتراك غير صالح" }, 400);
    }
    const p256dh = String(sub.keys?.p256dh || "").trim();
    const auth = String(sub.keys?.auth || "").trim();
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = (await readSession(request.headers.get("cookie") || "", env.SESSION_SECRET))?.sub || "";
    const schedule = cleanSchedule(body.schedule);
    const scheduleJson = JSON.stringify(schedule);

    const existingPush = await env.DB.prepare("SELECT owner_hash, p256dh, auth FROM push_subs WHERE endpoint = ?").bind(endpoint).first();
    let deviceSecret = String(body.deviceSecret || "");
    if (existingPush?.owner_hash && !(await secretMatches(deviceSecret, existingPush.owner_hash))) return json({ error: "غير مصرح" }, 403);
    if (!existingPush?.owner_hash && action === "sync") return json({ error: "اشترك أولًا" }, 403);
    if (existingPush && !existingPush.owner_hash && (existingPush.p256dh !== p256dh || existingPush.auth !== auth)) return json({ error: "غير مصرح" }, 403);
    if (!deviceSecret) deviceSecret = randomSecret();
    const ownerHash = await sha256(deviceSecret);
    if (action === "subscribe") {
      if (!p256dh || !auth) return json({ error: "مفاتيح الاشتراك ناقصة" }, 400);
      await env.DB.prepare(
        `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, tz, schedule, updated_at, owner_hash)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
         ON CONFLICT(endpoint) DO UPDATE SET
           user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
           tz = excluded.tz, schedule = excluded.schedule, owner_hash = excluded.owner_hash,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(endpoint, userId, p256dh, auth, tz, scheduleJson, ownerHash).run();
      return json({ ok: true, deviceSecret });
    }

    await env.DB.prepare(`UPDATE push_subs SET user_id = ?, tz = ?, schedule = ?, owner_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE endpoint = ?`).bind(userId, tz, scheduleJson, ownerHash, endpoint).run();
    return json({ ok: true });
  }

  if (action === "unsubscribe") {
    const endpoint = String(body.endpoint || "").trim();
    const row = endpoint ? await env.DB.prepare("SELECT owner_hash FROM push_subs WHERE endpoint = ?").bind(endpoint).first() : null;
    if (row?.owner_hash && !(await secretMatches(String(body.deviceSecret || ""), row.owner_hash))) return json({ error: "غير مصرح" }, 403);
    if (endpoint) {
      await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
    }
    return json({ ok: true });
  }

  if (action === "ack") {
    const endpoint = String(body.endpoint || "").trim();
    const key = String(body.key || "").trim();
    if (!endpoint || !key) return json({ error: "طلب ناقص" }, 400);
    const row = await env.DB.prepare("SELECT owner_hash FROM push_subs WHERE endpoint = ?").bind(endpoint).first();
    if (!row?.owner_hash || !(await secretMatches(String(body.deviceSecret || ""), row.owner_hash))) return json({ error: "غير مصرح" }, 403);
    try {
      const result = await ackDose(env.DB, endpoint, key);
      return json({ ok: true, ...result });
    } catch {
      return json({ error: "تعذر تأكيد الجرعة" }, 500);
    }
  }

  if (action === "dispatch") {
    const secret = env.PUSH_CRON_SECRET;
    if (!secret) {
      return json({ error: "الخدمة غير متاحة مؤقتًا" }, 503);
    }
    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const provided = request.headers.get("x-push-secret") || bearer;
    if (!(await secretMatches(provided, await sha256(secret)))) {
      return json({ error: "غير مصرح" }, 401);
    }
    const dryRun = Boolean(body.dryRun);
    const serviceAccount = parseServiceAccount(env);
    const fcm = serviceAccount ? await dispatchFcmDue(env.DB, serviceAccount, { dryRun }) : { configured: false };
    const webpush = await dispatchDue(env.DB, { dryRun });
    return json({ ok: true, fcm, webpush, ...webpush });
  }

  return json({ error: "عملية غير مدعومة" }, 400);
}

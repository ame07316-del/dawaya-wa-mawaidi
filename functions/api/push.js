function isAllowedPushEndpoint(v){try{const u=new URL(v);return u.protocol==="https:"&&/(^|\.)(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(u.hostname)}catch{return false}}
// واجهة الإشعارات في Cloudflare Pages (Firebase FCM + Web Push).
import { ensurePushTables, getVapidKeys, dispatchDue, ackDose } from "../../vendor/push-lib.js";
import { ensureFcmTables, getFirebasePublicConfig, parseServiceAccount, dispatchFcmDue, ackFcmDose } from "../../vendor/fcm-lib.js";

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "قاعدة D1 غير مربوطة" }, 503);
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
  if (!env.DB) return json({ error: "قاعدة D1 غير مربوطة" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400); }

  const action = String(body.action || "");
  await ensurePushTables(env.DB);
  await ensureFcmTables(env.DB);

  if (action === "fcm_subscribe" || action === "fcm_sync") {
    const token = String(body.token || "").trim();
    if (!token || token.length < 20) {
      return json({ error: "رمز الجهاز (Device Token) غير صالح" }, 400);
    }
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = String(body.userId || "").slice(0, 128);
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    const scheduleJson = JSON.stringify(schedule.slice(0, 200));

    if (action === "fcm_subscribe") {
      await env.DB.prepare(
        `INSERT INTO fcm_tokens (token, user_id, tz, schedule, updated_at)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(token) DO UPDATE SET
           user_id = excluded.user_id,
           tz = excluded.tz,
           schedule = excluded.schedule,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(token, userId, tz, scheduleJson).run();
      return json({ ok: true });
    }

    await env.DB.prepare(
      `UPDATE fcm_tokens SET user_id = ?, tz = ?, schedule = ?, updated_at = CURRENT_TIMESTAMP WHERE token = ?`
    ).bind(userId, tz, scheduleJson, token).run();
    return json({ ok: true });
  }

  if (action === "fcm_unsubscribe") {
    const token = String(body.token || "").trim();
    if (token) {
      await env.DB.prepare("DELETE FROM fcm_tokens WHERE token = ?").bind(token).run();
    }
    return json({ ok: true });
  }

  if (action === "fcm_ack") {
    const token = String(body.token || "").trim();
    const key = String(body.key || "").trim();
    if (!token || !key) return json({ error: "token و key مطلوبين" }, 400);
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
    if (!endpoint || !isAllowedPushEndpoint(endpoint)) {
      return json({ error: "رابط الاشتراك غير صالح" }, 400);
    }
    const p256dh = String(sub.keys?.p256dh || "").trim();
    const auth = String(sub.keys?.auth || "").trim();
    const tz = String(body.tz || "UTC").slice(0, 64);
    const userId = String(body.userId || "").slice(0, 128);
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    const scheduleJson = JSON.stringify(schedule.slice(0, 200));

    if (action === "subscribe") {
      if (!p256dh || !auth) return json({ error: "مفاتيح الاشتراك ناقصة" }, 400);
      await env.DB.prepare(
        `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, tz, schedule, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON CONFLICT(endpoint) DO UPDATE SET
           user_id = excluded.user_id,
           p256dh = excluded.p256dh,
           auth = excluded.auth,
           tz = excluded.tz,
           schedule = excluded.schedule,
           updated_at = CURRENT_TIMESTAMP`
      ).bind(endpoint, userId, p256dh, auth, tz, scheduleJson).run();
      return json({ ok: true });
    }

    await env.DB.prepare(
      `UPDATE push_subs SET user_id = ?, tz = ?, schedule = ?, updated_at = CURRENT_TIMESTAMP WHERE endpoint = ?`
    ).bind(userId, tz, scheduleJson, endpoint).run();
    return json({ ok: true });
  }

  if (action === "unsubscribe") {
    const endpoint = String(body.endpoint || "").trim();
    if (endpoint) {
      await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
    }
    return json({ ok: true });
  }

  if (action === "ack") {
    const endpoint = String(body.endpoint || "").trim();
    const key = String(body.key || "").trim();
    if (!endpoint || !key) return json({ error: "endpoint و key مطلوبين" }, 400);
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
    if (provided !== secret) {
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

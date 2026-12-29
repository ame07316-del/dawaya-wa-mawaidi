// واجهة Web Push في Cloudflare Pages (تخزين الاشتراكات + إرسال التنبيهات المستحقة).
import { ensurePushTables, getVapidKeys, dispatchDue, ackDose } from "../../vendor/push-lib.js";

function json(data, status = 200) {
  return Response.json(data, { status });
}

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ error: "قاعدة D1 غير مربوطة" }, 503);
  try {
    const keys = await getVapidKeys(env.DB);
    return json({ publicKey: keys.publicKey });
  } catch {
    return json({ error: "تعذر تجهيز مفتاح التنبيهات" }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة D1 غير مربوطة" }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400); }

  const action = String(body.action || "");
  await ensurePushTables(env.DB);

  if (action === "subscribe" || action === "sync") {
    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || body.endpoint || "").trim();
    if (!endpoint || !endpoint.startsWith("https://")) {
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
      return json({ error: "PUSH_CRON_SECRET غير مضبوط في الخادم" }, 503);
    }
    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const provided = request.headers.get("x-push-secret") || bearer;
    if (provided !== secret) {
      return json({ error: "غير مصرح" }, 401);
    }
    const summary = await dispatchDue(env.DB, { dryRun: Boolean(body.dryRun) });
    return json({ ok: true, ...summary });
  }

  return json({ error: "عملية غير مدعومة" }, 400);
}

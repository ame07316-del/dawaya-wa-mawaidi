import { rateLimit, clientIp, originOk, cleanMedications } from "../../vendor/security-lib.js";
// وسيط قراءة الروشتة على Cloudflare: المفتاح من Secrets فقط، ولا يوضع في كود المتصفح.
// أخطاء Gemini تُصنّف بأكواد آمنة فقط، دون نص المزود الخام أو أي جزء من المفتاح.
const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
const PROMPT = "اقرأ الروشتة واستخرج الأدوية فقط. أعد JSON فقط بالشكل {\"medications\":[{\"name\":\"\",\"dose\":\"\",\"time\":\"\",\"frequencyHours\":0,\"qty\":30}]}. time للميعاد الصريح فقط واتركه فارغًا إن لم يُكتب. frequencyHours هو عدد الساعات بين الجرعات إن كُتب مثل كل 12 ساعة أو كل 24 ساعة، وإلا 0. اكتب نص التكرار أيضًا داخل dose. لا تخمن كلمة غير واضحة واكتبها كما تراها مع علامة استفهام.";
function classifyProviderError(status, body) {
  const text = JSON.stringify(body || {});
  if (/API_KEY_INVALID|API key not valid|invalid api key/i.test(text))
    return { code: "API_KEY_INVALID", http: 503, message: "مفتاح خدمة قراءة الروشتة غير صالح، يحتاج تحديثًا من الإدارة" };
  if (status === 401 || status === 403 || /PERMISSION_DENIED/i.test(text))
    return { code: "PERMISSION_DENIED", http: 503, message: "خدمة قراءة الروشتة غير مفعّلة لهذا المفتاح" };
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(text))
    return { code: "RESOURCE_EXHAUSTED", http: 429, message: "وصلنا لحد استخدام قراءة الروشتة دلوقتي، جرّب بعد شوية" };
  if (status === 400)
    return { code: "PROVIDER_BAD_REQUEST", http: 502, message: "تعذرت قراءة الصورة، جرّب صورة أوضح" };
  return { code: "PROVIDER_UNAVAILABLE", http: 502, message: "خدمة قراءة الروشتة مش متاحة دلوقتي، جرّب تاني" };
}
export async function onRequestPost({ request, env }) {
  if (!originOk(request.url, request.headers.get("origin"))) return Response.json({ error: "طلب غير مسموح", code: "ORIGIN" }, { status: 403 });
  const rl = rateLimit(`prescription:${clientIp(request.headers)}`, 6, 3600e3);
  if (!rl.ok) return Response.json({ error: "محاولات كتير، جرّب بعد شوية", code: "RATE_LIMIT" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  const key = env.GOOGLE_AI_API_KEY || env.GEMINI_API_KEY || "";
  if (!key) return Response.json({ error: "الخدمة غير متاحة مؤقتًا", code: "KEY_NOT_CONFIGURED" }, { status: 503 });
  let body;
  try { body = await request.json(); } catch { return Response.json({ error: "طلب غير صالح", code: "INVALID_REQUEST" }, { status: 400 }); }
  const image = String(body.image || "");
  const m = image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m || image.length > 4000000)
    return Response.json({ error: "صورة غير صالحة أو كبيرة", code: "INVALID_IMAGE" }, { status: 400 });
  let lastError = null;
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: m[1], data: m[2] } }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        lastError = classifyProviderError(r.status, j);
        if (["API_KEY_INVALID", "PERMISSION_DENIED", "RESOURCE_EXHAUSTED"].includes(lastError.code)) break;
        continue;
      }
      const text = j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}";
      const out = JSON.parse(text);
      const medications = cleanMedications(out.medications);
      return Response.json({ medications });
    } catch {
      lastError = { code: "PROVIDER_UNAVAILABLE", http: 502, message: "خدمة قراءة الروشتة مش متاحة دلوقتي، جرّب تاني" };
    }
  }
  console.error("prescription_failed", lastError?.code || "UNKNOWN");
  return Response.json(
    { error: lastError?.message || "تعذرت قراءة الروشتة", code: lastError?.code || "PROVIDER_UNAVAILABLE" },
    { status: lastError?.http || 502 }
  );
}

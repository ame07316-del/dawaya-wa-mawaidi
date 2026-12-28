// قراءة الروشتة على Cloudflare Pages: المفتاح GEMINI_API_KEY من Secrets فقط، ولا يوضع في كود المتصفح.
const MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];
const KEY_NAMES = ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"];
const readKey = env => {
  for (const name of KEY_NAMES) {
    const value = String(env[name] || "").trim();
    if (value) return { name, value };
  }
  return { name: "", value: "" };
};
const MAX_DATA_URL = 4_000_000;

const PROMPT = [
  "إنت بتقرأ صورة روشتة طبية (مكتوبة بخط اليد أو مطبوعة) لمريض مصري.",
  "المطلوب: استخرج كل الأدوية اللي في الصورة بالعربي زي ما هي مكتوبة.",
  'أعد JSON فقط بالشكل: {"medications":[{"name":"","dose":"","time":"","qty":30}]}',
  "قواعد:",
  "- name: الاسم التجاري أو العلمي كما هو مكتوب (مثال: كونكور 5 مجم).",
  "- dose: الجرعة (مثال: قرص واحد بعد الأكل، كبسولة مرة يوميًا).",
  "- time: ميعاد الجرعة بصيغة عربية بسيطة (مثال: 9:00 صباحًا، مرتين يوميًا).",
  "- qty: عدد العلب أو الأقراص لو مكتوب، وإلا 30.",
  "- لو كلمة مش واضحة خالص، اكتبها زي ما شوفتها وحط بعدها علامة استفهام ؟.",
  "- متخترعش دواء مش موجود في الصورة، ولو مفيش أدوية واضحة أعد {\"medications\":[]}."
].join("\n");

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

function parseJson(text) {
  const clean = String(text || "").replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(clean); } catch { /* salvage below */ }
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)); } catch { return null; }
  }
  return null;
}

export async function onRequestGet({ env }) {
  const key = readKey(env);
  return json({ ok: true, configured: Boolean(key.value), env: key.name, platform: "cloudflare", looked: KEY_NAMES });
}

export async function onRequestPost({ request, env }) {
  const key = readKey(env);
  if (!key.value) {
    return json({ error: "خدمة قراءة الروشتة مش مفعّلة: مفيش مفتاح Gemini في Secrets على Cloudflare Pages.", looked: KEY_NAMES, platform: "cloudflare" }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "طلب غير صالح" }, 400); }

  const image = String(body.image || "");
  const match = image.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return json({ error: "الصورة غير صالحة. صوّرها تاني بصيغة JPG." }, 400);
  if (image.length > MAX_DATA_URL) return json({ error: "الصورة كبيرة أوي. جرّب صورة أبعد شوية أو أقل جودة." }, 413);
  if (match[2].length < 2000) return json({ error: "الصورة فاضية أو مش واضحة." }, 400);

  let lastStatus = 0;
  for (const model of MODELS) {
    try {
      const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key.value },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: PROMPT }, { inline_data: { mime_type: match[1] === "image/jpg" ? "image/jpeg" : match[1], data: match[2] } }] }],
          generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
        })
      });
      if (!upstream.ok) {
        lastStatus = upstream.status;
        if ([400, 401, 403, 404, 429, 503].includes(upstream.status)) continue;
        break;
      }
      const data = await upstream.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      const parsed = parseJson(text);
      if (!parsed) {
        if (!text) return json({ error: "الصورة مش واضحة كفاية لقراءة الأدوية. جرّب صورة أقرب وفي نور أحسن." }, 422);
        continue;
      }
      const medications = Array.isArray(parsed.medications)
        ? parsed.medications
            .filter(m => m && String(m.name || "").trim())
            .slice(0, 15)
            .map(m => ({
              name: String(m.name).trim().slice(0, 80),
              dose: String(m.dose || "").trim().slice(0, 80),
              time: String(m.time || "").trim().slice(0, 80),
              qty: Math.max(0, Math.min(999, Number(m.qty) || 30))
            }))
        : [];
      return json({ medications, model });
    } catch { lastStatus = 502; }
  }

  const message = lastStatus === 401 || lastStatus === 403
    ? "مفتاح قراءة الروشتة مرفوض من جوجل. اتأكد إن GEMINI_API_KEY صح."
    : lastStatus === 429
      ? "خدمة القراءة مشغولة أو تجاوزت الحد المسموح. جرّب بعد دقيقة."
      : "تعذرت قراءة الروشتة من الخادم. جرّب صورة تانية.";
  return json({ error: message }, 502);
}

// قراءة الروشتة على Vercel: المفتاح GEMINI_API_KEY من Environment Variables فقط، ولا يوصل للمتصفح أبدًا.
const MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];
// أسماء بديلة شائعة — عشان لو المفتاح اتسمى بأي اسم منهم الخدمة تشتغل.
const KEY_NAMES = ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"];
const readKey = () => {
  for (const name of KEY_NAMES) {
    const value = String(process.env[name] || "").trim();
    if (value) return { name, value };
  }
  return { name: "", value: "" };
};
const MAX_DATA_URL = 4_000_000; // 4MB تقريبًا — أقل من حد Vercel لجسم الطلب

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

function cors(res) {
  res.setHeader("Cache-Control", "no-store");
}

async function callGemini(model, mime, data, apiKey) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data } }] }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
    })
  });
}

function parseJson(text) {
  const clean = String(text || "").replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(clean); } catch { /* try to salvage the first JSON object */ }
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)); } catch { return null; }
  }
  return null;
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "GET") {
    const key = readKey();
    return res.status(200).json({ ok: true, configured: Boolean(key.value), env: key.name, platform: "vercel", looked: KEY_NAMES });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "method" });

  const key = readKey();
  const apiKey = key.value;
  if (!apiKey) {
    return res.status(503).json({
      error: "خدمة قراءة الروشتة مش مفعّلة: مفيش مفتاح Gemini في Environment Variables على Vercel.",
      looked: KEY_NAMES,
      platform: "vercel"
    });
  }

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "طلب غير صالح" }); }
  }
  const image = String(body.image || "");
  const match = image.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return res.status(400).json({ error: "الصورة غير صالحة. صوّرها تاني بصيغة JPG." });
  if (image.length > MAX_DATA_URL) return res.status(413).json({ error: "الصورة كبيرة أوي. جرّب صورة أبعد شوية أو أقل جودة." });
  if (match[2].length < 2000) return res.status(400).json({ error: "الصورة فاضية أو مش واضحة." });

  let lastStatus = 0;
  for (const model of MODELS) {
    try {
      const upstream = await callGemini(model, match[1] === "image/jpg" ? "image/jpeg" : match[1], match[2], apiKey);
      if (!upstream.ok) {
        lastStatus = upstream.status;
        // 404/429 → جرّب موديل تاني، وغير كده وقف
        if ([400, 401, 403, 404, 429, 503].includes(upstream.status)) continue;
        break;
      }
      const data = await upstream.json();
      const candidate = data?.candidates?.[0];
      const text = candidate?.content?.parts?.map(p => p.text || "").join("") || "";
      const parsed = parseJson(text);
      if (!parsed) {
        if (!text) return res.status(422).json({ error: "الصورة مش واضحة كفاية لقراءة الأدوية. جرّب صورة أقرب وفي نور أحسن." });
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
      return res.status(200).json({ medications, model });
    } catch {
      lastStatus = 502;
    }
  }

  const message = lastStatus === 401 || lastStatus === 403
    ? "مفتاح قراءة الروشتة مرفوض من جوجل. اتأكد إن GEMINI_API_KEY صح."
    : lastStatus === 429
      ? "خدمة القراءة مشغولة أو تجاوزت الحد المسموح. جرّب بعد دقيقة."
      : "تعذرت قراءة الروشتة من الخادم. جرّب صورة تانية.";
  return res.status(502).json({ error: message });
}

// وسيط قراءة الروشتة لنسخة Vercel: مفتاح Gemini من Environment Variables فقط.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "GEMINI_API_KEY غير مضبوط" });

  const body = req.body || {};
  const image = String(body.image || "");
  const m = image.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m || image.length > 4000000) return res.status(400).json({ error: "صورة غير صالحة أو كبيرة" });

  const prompt = 'اقرأ الروشتة واستخرج الأدوية فقط. أعد JSON فقط بالشكل {"medications":[{"name":"","dose":"","time":"","qty":30}]}. لا تخمن كلمة غير واضحة واكتبها كما تراها مع علامة استفهام.';
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: m[1], data: m[2] } }] }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });
    if (!r.ok) return res.status(502).json({ error: "تعذرت قراءة الروشتة" });
    const j = await r.json();
    const text = j.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "{}";
    const out = JSON.parse(text);
    return res.status(200).json({ medications: Array.isArray(out.medications) ? out.medications : [] });
  } catch {
    return res.status(502).json({ error: "نتيجة غير مفهومة" });
  }
}

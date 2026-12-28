// Vercel proxy for the Cloudflare D1 account-deletion endpoint.
// Set ACCOUNT_DELETE_URL to the full HTTPS URL of /api/account/delete on Cloudflare.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });

  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "طلب غير صالح" }); }
  }
  const confirmation = String(body.confirmation || "").trim();
  if (confirmation !== "حذف") return res.status(400).json({ error: "اكتب «حذف» لتأكيد الحذف" });
  const credential = String(body.credential || "");
  const cookie = req.headers.cookie || "";
  if (!credential && !cookie) return res.status(401).json({ error: "تحقق من حساب Google أولًا" });

  const endpoint = process.env.ACCOUNT_DELETE_URL;
  if (!endpoint) return res.status(503).json({ error: "ACCOUNT_DELETE_URL غير مضبوط في Vercel" });

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ credential, confirmation })
    });
    const text = await upstream.text();
    let data;
    try { data = JSON.parse(text); } catch { return res.status(502).json({ error: "نتيجة غير مفهومة من خدمة الحذف" }); }
    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) res.setHeader("Set-Cookie", setCookie);
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(502).json({ error: "تعذر الوصول إلى خدمة حذف الحساب" });
  }
}

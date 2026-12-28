export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: "GOOGLE_CLIENT_ID غير مضبوط" });
  try {
    const { credential, role = "elder" } = req.body || {};
    if (!credential) return res.status(400).json({ error: "credential" });
    if (!["elder", "son", "admin"].includes(role)) return res.status(400).json({ error: "نوع حساب غير صحيح" });

    const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential));
    const j = await r.json();
    const validIss = ["accounts.google.com", "https://accounts.google.com"].includes(j.iss);
    const notExpired = Number(j.exp) * 1000 > Date.now();
    const emailOk = !j.email || j.email_verified === true || j.email_verified === "true";

    if (!r.ok || j.aud !== process.env.GOOGLE_CLIENT_ID || !validIss || !notExpired || !j.sub) {
      return res.status(401).json({ error: "تعذر التحقق من حساب Google" });
    }
    if (!emailOk) {
      return res.status(401).json({ error: "بريد Google غير مؤكد" });
    }

    return res.status(200).json({
      user: {
        id: "google:" + j.sub,
        name: j.name || j.email || "مستخدم Google",
        email: j.email || "",
        picture: j.picture || "",
        role
      }
    });
  } catch {
    return res.status(500).json({ error: "server" });
  }
}

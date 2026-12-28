import { readSession } from "./google.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "method" });
  const session = await readSession(req.headers.cookie || "", process.env.SESSION_SECRET);
  if (!session) return res.status(401).json({ error: "جلسة Google غير صالحة" });
  return res.status(200).json({
    user: {
      id: session.sub,
      name: session.name || "",
      email: session.email || "",
      picture: session.picture || "",
      role: session.role || "elder"
    }
  });
}

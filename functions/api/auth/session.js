import { readSession } from "./google.js";

export async function onRequestGet({ request, env }) {
  const session = await readSession(request.headers.get("cookie") || "", env.SESSION_SECRET);
  if (!session) return Response.json({ error: "جلسة Google غير صالحة" }, { status: 401, headers: { "cache-control": "no-store" } });
  return Response.json({
    user: {
      id: session.sub,
      name: session.name || "",
      email: session.email || "",
      picture: session.picture || "",
      role: session.role || "elder"
    }
  }, { headers: { "cache-control": "no-store" } });
}

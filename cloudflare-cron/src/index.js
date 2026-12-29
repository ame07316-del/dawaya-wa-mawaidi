async function dispatch(env) {
  const response = await fetch(env.PUSH_DISPATCH_URL || "https://dawaya-wa-mawaidi.vercel.app/api/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-push-secret": env.PUSH_CRON_SECRET || ""
    },
    body: JSON.stringify({ action: "dispatch" })
  });
  if (!response.ok) throw new Error(`Push dispatch failed: ${response.status}`);
  return response;
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(dispatch(env));
  },
  async fetch(request, env) {
    if (request.method !== "POST" || request.headers.get("x-push-secret") !== env.PUSH_CRON_SECRET) {
      return new Response("Not found", { status: 404 });
    }
    const response = await dispatch(env);
    return new Response(await response.text(), {
      status: response.status,
      headers: { "Content-Type": "application/json" }
    });
  }
};

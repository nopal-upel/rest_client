function failure(status, error) {
  return Response.json({ error }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname !== "/health" && pathname !== "/api" && !pathname.startsWith("/api/")) {
      return new Response("Not found", { status: 404 });
    }

    const backend = URL.parse(env.API_ORIGIN);
    if (!backend || backend.protocol !== "https:" || backend.hostname === url.hostname ||
        backend.username || backend.password || backend.pathname !== "/" ||
        backend.search || backend.hash) {
      return failure(503, "Backend Plix belum terhubung. Periksa API_ORIGIN di Worker.");
    }

    backend.pathname = pathname;
    backend.search = url.search;
    try {
      const upstream = new Request(backend, request);
      return await fetch(upstream, { redirect: "manual" });
    } catch {
      return failure(502, "Server Plix tidak dapat dihubungi.");
    }
  },
};

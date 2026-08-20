const DEFAULT_ORIGIN = "https://sealrail-origin.159.69.241.122.sslip.io";

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function copyResponseHeaders(source) {
  const headers = new Headers();
  for (const [name, value] of source) {
    if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase())) {
      headers.set(name, value);
    }
  }
  headers.set("cache-control", "no-store");
  headers.set("x-sealrail-proxy", "cloudflare-workers");
  return headers;
}

async function handle(request) {
  const incoming = new URL(request.url);

  if (incoming.pathname === "/__proxy_health") {
    return Response.json({
      status: "ok",
      proxy: "cloudflare-workers",
      origin: DEFAULT_ORIGIN,
    }, {
      headers: { "cache-control": "no-store" },
    });
  }

  const origin = new URL(DEFAULT_ORIGIN);
  origin.pathname = incoming.pathname;
  origin.search = incoming.search;

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", "https");
  headers.set("x-sealrail-forwarded-by", "cloudflare-workers");

  try {
    const upstream = await fetch(origin, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    });

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: copyResponseHeaders(upstream.headers),
    });
  } catch {
    return Response.json({
      status: "error",
      error: "upstream_unavailable",
    }, {
      status: 502,
      headers: {
        "cache-control": "no-store",
        "x-sealrail-proxy": "cloudflare-workers",
      },
    });
  }
}

addEventListener("fetch", (event) => {
  event.respondWith(handle(event.request));
});

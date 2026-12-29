// Vercel Edge Middleware：透明转发到魔搭创空间，自动补齐平台要求的 Referer / UA
export const config = { matcher: "/:path*" };

const TARGET = "https://zfq127-lp-tracker.ms.show";
const REFERER = "https://www.modelscope.cn/studios/zfq127/lp-tracker";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const DROP_REQ = ["host", "connection", "content-length", "accept-encoding", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "x-vercel-id", "cdn-loop", "x-vercel-deployment-url"];
const DROP_RES = ["content-encoding", "content-length", "transfer-encoding", "connection", "set-cookie", "content-security-policy"];

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-store" },
  });
}

export default async function middleware(req) {
  const u = new URL(req.url);

  if (u.pathname === "/__ping") {
    return json({ ok: true, where: "vercel-edge", target: TARGET, method: req.method, path: u.pathname });
  }

  if (u.pathname === "/__probe") {
    const t0 = Date.now();
    try {
      const r = await fetch(TARGET + "/health", {
        headers: { referer: REFERER, "user-agent": UA, "accept-encoding": "identity" },
        signal: AbortSignal.timeout(15000),
      });
      const txt = await r.text();
      return json({ ok: true, stage: "fetch", status: r.status, ms: Date.now() - t0, body: txt.slice(0, 400) });
    } catch (e) {
      return json({ ok: false, stage: "fetch", ms: Date.now() - t0, name: String(e && e.name ? e.name : ""), error: String(e && e.message ? e.message : e) }, 502);
    }
  }

  const target = TARGET + u.pathname + u.search;

  const headers = new Headers();
  req.headers.forEach((v, k) => {
    if (DROP_REQ.indexOf(k.toLowerCase()) >= 0) return;
    headers.set(k, v);
  });
  headers.set("referer", REFERER);
  headers.set("user-agent", UA);
  headers.set("accept-encoding", "identity");

  const init = { method: req.method, headers: headers, redirect: "manual", signal: AbortSignal.timeout(20000) };
  if (req.method !== "GET" && req.method !== "HEAD" && req.body) {
    init.body = req.body;
    init.duplex = "half";
  }

  try {
    const r = await fetch(target, init);
    const out = new Headers();
    r.headers.forEach((v, k) => {
      if (DROP_RES.indexOf(k.toLowerCase()) >= 0) return;
      out.set(k, v);
    });
    out.set("access-control-allow-origin", "*");
    out.set("access-control-allow-headers", "*");
    out.set("access-control-allow-methods", "GET,POST,PUT,DELETE,OPTIONS");
    out.set("cache-control", "no-store");
    return new Response(r.body, { status: r.status, headers: out });
  } catch (e) {
    return json({ ok: false, stage: "proxy", target: target, name: String(e && e.name ? e.name : ""), error: String(e && e.message ? e.message : e) }, 502);
  }
}

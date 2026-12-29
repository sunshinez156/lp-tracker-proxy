// 透明代理：转发到魔搭创空间直连域名，并补齐平台要求的 Referer / UA
const TARGET = "https://zfq127-lp-tracker.ms.show";
const REFERER = "https://www.modelscope.cn/studios/zfq127/lp-tracker";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

const DROP_REQ = ["host", "connection", "content-length", "accept-encoding", "x-forwarded-for", "x-forwarded-proto", "x-forwarded-host", "x-nf-client-connection-ip", "x-nf-request-id", "x-nf-account-id", "x-nf-site-id", "cdn-loop"];
const DROP_RES = ["connection", "content-encoding", "content-length", "transfer-encoding", "keep-alive", "set-cookie"];

exports.handler = async (event) => {
  const raw = event.path || "/";
  const sub = raw.replace("/.netlify/functions/proxy", "") || "/";
  const qs = event.rawQuery ? "?" + event.rawQuery : "";
  const url = TARGET + sub + qs;

  const headers = {};
  for (const [k, v] of Object.entries(event.headers || {})) {
    if (DROP_REQ.indexOf(k.toLowerCase()) >= 0) continue;
    headers[k] = v;
  }
  headers["referer"] = REFERER;
  headers["user-agent"] = UA;
  headers["accept-encoding"] = "identity";

  const init = { method: event.httpMethod, headers: headers, redirect: "manual" };
  if (event.body && event.httpMethod !== "GET" && event.httpMethod !== "HEAD") {
    init.body = event.isBase64Encoded ? Buffer.from(event.body, "base64") : event.body;
  }

  try {
    const res = await fetch(url, init);
    const buf = Buffer.from(await res.arrayBuffer());
    const outHeaders = {};
    res.headers.forEach((v, k) => {
      if (DROP_RES.indexOf(k.toLowerCase()) >= 0) return;
      outHeaders[k] = v;
    });
    outHeaders["access-control-allow-origin"] = "*";
    outHeaders["access-control-allow-headers"] = "*";
    outHeaders["access-control-allow-methods"] = "GET,POST,PUT,DELETE,OPTIONS";
    outHeaders["cache-control"] = "no-store";

    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const isText = ["json", "text", "javascript", "xml", "html", "csv", "plain"].some((t) => ct.indexOf(t) >= 0);

    return {
      statusCode: res.status,
      headers: outHeaders,
      body: isText ? buf.toString("utf8") : buf.toString("base64"),
      isBase64Encoded: !isText,
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" },
      body: JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err), target: url }),
    };
  }
};

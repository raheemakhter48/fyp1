export default async function handler(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const subPath = url.searchParams.get("__path") || "";
  url.searchParams.delete("__path");
  const qs = url.searchParams.toString();
  const targetUrl = `http://137.23.40.141/api/${subPath}${qs ? `?${qs}` : ""}`;

  const headers = {};
  if (req.headers["content-type"]) {
    headers["content-type"] = req.headers["content-type"];
  }
  if (req.headers["authorization"]) {
    headers["authorization"] = req.headers["authorization"];
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    body = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
    });

    const contentType = upstream.headers.get("content-type") || "application/json";
    const text = await upstream.text();
    res.status(upstream.status).setHeader("Content-Type", contentType).send(text);
  } catch (err) {
    res.status(502).json({
      detail: "Cannot reach MindBalance backend on Oracle VPS.",
      error: String(err),
    });
  }
}

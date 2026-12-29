import http from "node:http";

import Asher from "../dist/index.mjs";

/**
 * Starts a local API that answers with `replies` in order (the last one
 * repeats) and records every request it gets.
 */
export async function mockApi(t, ...replies) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    requests.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: raw ? JSON.parse(raw) : undefined,
    });
    const reply = replies[Math.min(requests.length, replies.length) - 1];
    res.writeHead(reply.status ?? 200, { "Content-Type": "application/json", ...reply.headers });
    res.end(typeof reply.body === "string" ? reply.body : JSON.stringify(reply.body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  const client = (options = {}) =>
    new Asher({
      apiKey: "sk_test_x",
      baseURL: `http://127.0.0.1:${server.address().port}`,
      maxRetries: 0,
      ...options,
    });
  return { requests, client };
}

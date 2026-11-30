import { connect } from "cloudflare:sockets";

const ORIGIN_HOST = "node1.waifly.com";
const ORIGIN_PORT = 25014;
const MAX_RESPONSE_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 20000;

function concat(parts, total) {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

function decodeChunked(input) {
  const chunks = [];
  let pos = 0, total = 0;
  while (pos < input.length) {
    let end = pos;
    while (end + 1 < input.length && !(input[end] === 13 && input[end + 1] === 10)) end++;
    if (end + 1 >= input.length) break;                       // tolerate truncated tail
    const line = new TextDecoder().decode(input.subarray(pos, end)).split(";")[0].trim();
    const size = parseInt(line, 16);
    if (!Number.isFinite(size) || size < 0) throw new Error("Invalid chunk size");
    pos = end + 2;
    if (size === 0) break;
    const chunk = input.subarray(pos, Math.min(pos + size, input.length));
    chunks.push(chunk); total += chunk.length;
    pos += size + 2;
  }
  return concat(chunks, total);
}

function findHeaderEnd(bytes) {
  for (let i = 0; i + 3 < bytes.length; i++) {
    if (bytes[i] === 13 && bytes[i + 1] === 10 && bytes[i + 2] === 13 && bytes[i + 3] === 10) return i;
  }
  return -1;
}

// One raw HTTP/1.0 round trip to the Waifly origin.
// IMPORTANT: the write side is NOT closed (a half-close makes asyncio/aiohttp drop the connection
// before answering). With "Connection: close" the origin closes the socket itself when it is done.
async function roundTrip(payload) {
  const socket = connect({ hostname: ORIGIN_HOST, port: ORIGIN_PORT });
  let timer;
  try {
    const work = (async () => {
      await socket.opened;
      const writer = socket.writable.getWriter();
      await writer.write(payload);
      writer.releaseLock();
      const reader = socket.readable.getReader();
      const parts = [];
      let total = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_RESPONSE_BYTES) throw new Error("Origin response too large");
        parts.push(value);
        // stop early once the full response is in (Content-Length known and satisfied)
        const so_far = parts.length === 1 ? parts[0] : concat(parts, total);
        const he = findHeaderEnd(so_far);
        if (he >= 0) {
          const head = new TextDecoder().decode(so_far.subarray(0, he));
          const m = head.match(/^content-length:\s*(\d+)/im);
          if (m && total >= he + 4 + Number(m[1])) break;
          if (/^transfer-encoding:\s*chunked/im.test(head)) {
            const tail = so_far.subarray(Math.max(0, total - 5));
            if (new TextDecoder().decode(tail).endsWith("0\r\n\r\n")) break;
          }
        }
      }
      return concat(parts, total);
    })();
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("Timeout talking to Waifly (" + ORIGIN_HOST + ":" + ORIGIN_PORT + ")")), TIMEOUT_MS); });
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
    try { socket.close(); } catch {}
  }
}

function errorPage(title, detail) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<body style="font:16px system-ui;padding:20px;direction:ltr"><h3>${esc(title)}</h3><pre style="white-space:pre-wrap">${esc(detail)}</pre></body>`,
    { status: 502, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export default {
  async fetch(request) {
    try {
      const incoming = new URL(request.url);

      // --- diagnostics -------------------------------------------------------------
      if (incoming.pathname === "/__worker") {
        return new Response("worker v2 alive", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
      }
      if (incoming.pathname === "/__diag") {
        const t0 = Date.now();
        let out = `worker v2\norigin: ${ORIGIN_HOST}:${ORIGIN_PORT}\n`;
        try {
          const req = `GET /app HTTP/1.0\r\nHost: ${ORIGIN_HOST}:${ORIGIN_PORT}\r\nConnection: close\r\n\r\n`;
          const bytes = await roundTrip(new TextEncoder().encode(req));
          out += `ok in ${Date.now() - t0}ms, ${bytes.length} bytes\n--- first 500 chars ---\n` +
                 new TextDecoder().decode(bytes.subarray(0, 500));
        } catch (e) {
          out += `FAILED after ${Date.now() - t0}ms: ${e && e.message ? e.message : e}`;
        }
        return new Response(out, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
      }
      // -----------------------------------------------------------------------------

      const path = incoming.pathname + incoming.search;
      const method = request.method.toUpperCase();
      if (!["GET", "HEAD", "POST", "OPTIONS"].includes(method)) {
        return new Response("Method not allowed", { status: 405 });
      }
      const body = (method === "GET" || method === "HEAD" || method === "OPTIONS")
        ? new Uint8Array(0) : new Uint8Array(await request.arrayBuffer());

      const headers = new Headers(request.headers);
      for (const h of ["host", "connection", "content-length", "transfer-encoding", "cf-connecting-ip", "x-forwarded-for", "accept-encoding"]) headers.delete(h);
      headers.set("Connection", "close");
      headers.set("X-Forwarded-For", request.headers.get("CF-Connecting-IP") || "");
      if (body.length) headers.set("Content-Length", String(body.length));

      let raw = `${method} ${path} HTTP/1.0\r\nHost: ${ORIGIN_HOST}:${ORIGIN_PORT}\r\n`;
      for (const [k, v] of headers) raw += `${k}: ${v}\r\n`;
      raw += "\r\n";
      const head = new TextEncoder().encode(raw);
      const payload = new Uint8Array(head.length + body.length);
      payload.set(head); payload.set(body, head.length);

      const bytes = await roundTrip(payload);
      const split = findHeaderEnd(bytes);
      if (split < 0) {
        return errorPage("Waifly returned an invalid/empty response", `received ${bytes.length} bytes. Open /__diag for details.`);
      }

      const lines = new TextDecoder().decode(bytes.subarray(0, split)).split("\r\n");
      const statusMatch = lines.shift().match(/^HTTP\/\d(?:\.\d)?\s+(\d{3})/);
      if (!statusMatch) return errorPage("Invalid origin status line", lines.join("\n"));

      const status = Number(statusMatch[1]);
      const responseHeaders = new Headers();
      let isChunked = false;
      for (const line of lines) {
        const p = line.indexOf(":");
        if (p < 1) continue;
        const name = line.slice(0, p).trim();
        const value = line.slice(p + 1).trim();
        const lname = name.toLowerCase();
        if (lname === "transfer-encoding" && /chunked/i.test(value)) isChunked = true;
        if (["connection", "transfer-encoding", "content-length", "keep-alive", "content-encoding"].includes(lname)) continue;
        try { responseHeaders.append(name, value); } catch {}
      }

      let responseBody = bytes.subarray(split + 4);
      if (isChunked) responseBody = decodeChunked(responseBody);
      if (method === "HEAD" || status === 204 || status === 304) responseBody = new Uint8Array(0);

      return new Response(responseBody, { status, headers: responseHeaders });
    } catch (error) {
      return errorPage("Waifly proxy error", error && error.message ? error.message : error);
    }
  }
};

/* eslint-disable @typescript-eslint/no-require-imports */
// Mock Formspree provider for automated tests. NEVER talks to the real service.
// Modes (POST /__mode {mode}): ok | invalid | rate | fail | slow | notok. GET /__log returns received payloads. POST /__reset clears.
const http = require("http");
let mode = "ok"; let log = [];
const server = http.createServer((req, res) => {
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => {
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.url === "/__mode") { mode = JSON.parse(body).mode; return send(200, { mode }); }
    if (req.url === "/__reset") { log = []; mode = "ok"; return send(200, {}); }
    if (req.url === "/__log") return send(200, log);
    if (req.url.startsWith("/f/")) {
      let parsed = {}; try { parsed = JSON.parse(body); } catch {}
      if (mode === "ok" || mode === "slow" || mode === "notok") log.push(parsed);
      if (mode === "ok") return send(200, { ok: true });
      if (mode === "notok") return send(200, { ok: false, error: "nope" });
      if (mode === "invalid") return send(422, { errors: [{ message: "bad" }] });
      if (mode === "rate") return send(429, { error: "rate" });
      if (mode === "fail") return send(500, { error: "boom" });
      if (mode === "slow") return setTimeout(() => send(200, { ok: true }), 12000);
    }
    send(404, {});
  });
});
module.exports = { start: (port = 3999) => new Promise((r) => server.listen(port, "127.0.0.1", () => r(server))), server };
if (require.main === module) module.exports.start().then(() => console.log("mock formspree on 3999"));

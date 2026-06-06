// scripts/dev-server.js
// Zero-dependency local dev server (Node 18+). Serves /public and implements
// /api/quote and /api/fx using the same provider as production. Run with:
//   node scripts/dev-server.js
// It reads your key from .env automatically.

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

// --- load .env (simple parser, no dependency) ------------------------------
(function loadEnv() {
  try {
    const p = path.join(__dirname, "..", ".env");
    if (!fs.existsSync(p)) return;
    fs.readFileSync(p, "utf8").split(/\r?\n/).forEach((line) => {
      if (!line || line.trim().startsWith("#")) return;
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    });
  } catch (e) {
    console.warn("Could not read .env:", e.message);
  }
})();

const { getQuotes, getFx } = require("../lib/provider");

const PUBLIC = path.join(__dirname, "..", "public");
const PORT = process.env.PORT || 3000;
const TYPES = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".png": "image/png", ".webmanifest": "application/manifest+json",
};

function sendJSON(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const u = url.parse(req.url, true);
  try {
    if (u.pathname === "/api/quote") {
      const symbols = String(u.query.symbols || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (!symbols.length) return sendJSON(res, 400, { error: "Provide ?symbols=AAPL,MSFT" });
      const quotes = await getQuotes(symbols);
      return sendJSON(res, 200, { quotes, asOf: new Date().toISOString() });
    }
    if (u.pathname === "/api/fx") {
      const pairs = String(u.query.pairs || "").split(",").map((s) => s.trim()).filter(Boolean);
      if (!pairs.length) return sendJSON(res, 400, { error: "Provide ?pairs=USD/GBP" });
      const rates = await getFx(pairs);
      return sendJSON(res, 200, { rates, asOf: new Date().toISOString() });
    }

    // --- static files ---
    let fp = path.join(PUBLIC, u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname));
    if (!fp.startsWith(PUBLIC)) { res.writeHead(403); return res.end("Forbidden"); }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(PUBLIC, "index.html");
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  } catch (e) {
    sendJSON(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`\n  Anchor dev server running → http://localhost:${PORT}`);
  if (!process.env.TWELVEDATA_API_KEY) {
    console.log("  ⚠  No TWELVEDATA_API_KEY found. Copy .env.example to .env and add your key.\n");
  } else {
    console.log("  ✓  API key loaded. Prices will fetch live.\n");
  }
});

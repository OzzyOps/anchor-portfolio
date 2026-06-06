// api/fx.js — Vercel serverless function
// GET /api/fx?pairs=USD/GBP,EUR/GBP  ->  { rates: [...], asOf }
const { getFx } = require("../lib/provider");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");
  try {
    const raw = (req.query && req.query.pairs) || "";
    const pairs = String(raw).split(",").map((s) => s.trim()).filter(Boolean);
    if (!pairs.length) {
      return res.status(400).json({ error: "Provide ?pairs=USD/GBP,EUR/GBP" });
    }
    const rates = await getFx(pairs);
    return res.status(200).json({ rates, asOf: new Date().toISOString() });
  } catch (e) {
    return res.status(500).json({ error: e.message || "Failed to fetch FX" });
  }
};

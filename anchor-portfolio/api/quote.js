// api/quote.js — Vercel serverless function
// GET /api/quote?symbols=AAPL,MSFT,RIO  ->  { quotes: [...], asOf }
const { getQuotes } = require("../lib/provider");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");
  try {
    const raw = (req.query && req.query.symbols) || "";
    const symbols = String(raw).split(",").map((s) => s.trim()).filter(Boolean);
    if (!symbols.length) {
      return res.status(400).json({ error: "Provide ?symbols=AAPL,MSFT" });
    }
    const quotes = await getQuotes(symbols);
    return res.status(200).json({ quotes, asOf: new Date().toISOString() });
  } catch (e) {
    return res.status(500).json({ error: e.message || "Failed to fetch quotes" });
  }
};

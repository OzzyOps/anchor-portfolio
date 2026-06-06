// netlify/functions/quote.js — Netlify Functions handler
const { getQuotes } = require("../../lib/provider");

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };
  try {
    const raw = (event.queryStringParameters && event.queryStringParameters.symbols) || "";
    const symbols = String(raw).split(",").map((s) => s.trim()).filter(Boolean);
    if (!symbols.length) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Provide ?symbols=AAPL,MSFT" }) };
    }
    const quotes = await getQuotes(symbols);
    return { statusCode: 200, headers, body: JSON.stringify({ quotes, asOf: new Date().toISOString() }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message || "Failed to fetch quotes" }) };
  }
};

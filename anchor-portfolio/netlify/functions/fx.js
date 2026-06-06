// netlify/functions/fx.js — Netlify Functions handler
const { getFx } = require("../../lib/provider");

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Content-Type": "application/json",
  };
  try {
    const raw = (event.queryStringParameters && event.queryStringParameters.pairs) || "";
    const pairs = String(raw).split(",").map((s) => s.trim()).filter(Boolean);
    if (!pairs.length) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Provide ?pairs=USD/GBP,EUR/GBP" }) };
    }
    const rates = await getFx(pairs);
    return { statusCode: 200, headers, body: JSON.stringify({ rates, asOf: new Date().toISOString() }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message || "Failed to fetch FX" }) };
  }
};

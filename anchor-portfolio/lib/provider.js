// lib/provider.js
// ---------------------------------------------------------------------------
// Market-data provider abstraction.
//
// Default vendor: Twelve Data (https://twelvedata.com) — broad global coverage,
// a usable free tier, and a clean REST API. The API KEY is read from the
// environment (process.env.TWELVEDATA_API_KEY) and is NEVER sent to the browser.
//
// To switch vendors (Finnhub, Alpha Vantage, FMP, ...), reimplement getQuotes()
// and getFx() below to call that vendor and return the SAME normalized shape.
// Nothing else in the app needs to change.
// ---------------------------------------------------------------------------

const BASE = "https://api.twelvedata.com";

function apiKey() {
  const k = process.env.TWELVEDATA_API_KEY;
  if (!k) {
    throw new Error(
      "Missing TWELVEDATA_API_KEY. Set it as an environment variable " +
      "(locally in .env, or in your Vercel/Netlify project settings)."
    );
  }
  return k;
}

// --- tiny in-memory cache (per warm serverless instance) -------------------
// Limits duplicate upstream calls when the page refreshes rapidly. Cold starts
// reset it, which is fine. Not a substitute for the provider's own limits.
const cache = new Map();
const TTL_MS = 20 * 1000;
function getCached(key) {
  const e = cache.get(key);
  if (e && Date.now() - e.t < TTL_MS) return e.data;
  return null;
}
function setCached(key, data) {
  cache.set(key, { t: Date.now(), data });
  return data;
}

function toNum(x) {
  const n = parseFloat(x);
  return Number.isFinite(n) ? n : null;
}

// --- QUOTES ----------------------------------------------------------------
async function getQuotes(symbols) {
  const clean = [...new Set(symbols.map((s) => String(s).trim()).filter(Boolean))];
  if (!clean.length) return [];

  const cacheKey = "q:" + clean.join(",");
  const hit = getCached(cacheKey);
  if (hit) return hit;

  // Twelve Data /quote accepts a comma-separated list of symbols.
  const url = `${BASE}/quote?symbol=${encodeURIComponent(clean.join(","))}&apikey=${apiKey()}`;
  const resp = await fetch(url);
  const json = await resp.json();

  // For a single symbol the API returns one object; for many it returns a map
  // keyed by symbol: { "AAPL": {...}, "MSFT": {...} }.
  let rows = [];
  if (json && json.symbol) rows = [json];
  else if (json && typeof json === "object") rows = Object.values(json);

  const quotes = rows.filter(Boolean).map(normalizeQuote).filter((q) => q.symbol);
  return setCached(cacheKey, quotes);
}

function normalizeQuote(q) {
  // Provider error objects (e.g. symbol not found) come back per-symbol.
  if (q.status === "error" || q.code) {
    return { symbol: q.symbol || "", error: q.message || "not found", price: null };
  }
  return {
    symbol: q.symbol,
    name: q.name || null,
    exchange: q.exchange || null,
    micCode: q.mic_code || null,
    currency: q.currency || null,
    price: toNum(q.close),
    previousClose: toNum(q.previous_close),
    change: toNum(q.change),
    percentChange: toNum(q.percent_change),
    isMarketOpen: typeof q.is_market_open === "boolean" ? q.is_market_open : null,
    datetime: q.datetime || null,
  };
}

// --- FX --------------------------------------------------------------------
async function getFx(pairs) {
  const clean = [...new Set(pairs.map((p) => String(p).trim().toUpperCase()).filter(Boolean))];
  if (!clean.length) return [];

  const cacheKey = "fx:" + clean.join(",");
  const hit = getCached(cacheKey);
  if (hit) return hit;

  // exchange_rate is per-pair; portfolios usually span only a few currencies.
  const results = await Promise.all(
    clean.map(async (pair) => {
      try {
        const url = `${BASE}/exchange_rate?symbol=${encodeURIComponent(pair)}&apikey=${apiKey()}`;
        const resp = await fetch(url);
        const json = await resp.json();
        const rate = toNum(json.rate);
        return { pair, rate, error: rate == null ? json.message || "no rate" : null };
      } catch (e) {
        return { pair, rate: null, error: e.message };
      }
    })
  );
  return setCached(cacheKey, results);
}

module.exports = { getQuotes, getFx };

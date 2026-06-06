# Anchor — Portfolio Tracker

A self-hosted portfolio tracker with **live global market data**. Enter your holdings, hit refresh, and see per-holding profit/loss, allocation, concentration (single-stock risk), and plain-language observations — all in one dashboard. Your holdings are saved locally in your browser; your data-provider **API key stays server-side and is never exposed**.

> **This is a tracker, not investment advice.** It does not recommend what to buy or sell. Data is real-time only where your provider and plan license it — otherwise it is delayed (often ~15 min) or last-close. It does not account for dividends, fees, or taxes. For decisions about real money, consider a regulated financial adviser.

---

## What it does

- **Holdings table** — ticker, shares, average cost, currency. Per-holding value and P/L (money + %), colour-coded.
- **Summary** — total value, total invested, total P/L, and today's change (when the provider returns it).
- **Allocation by holding** — ranked bars.
- **By sector** — donut, *if* you enable the provider's profile endpoint (off by default to conserve API credits; see below).
- **Concentration** — largest position, top-3 weight, holdings count, and a Herfindahl diversification score with plain-language flags.
- **Observations** — factual read-outs of your own numbers (e.g. "your largest holding is X% of the portfolio"). Deliberately *not* advice.
- **Multi-currency** — pick a display currency; cross-currency holdings convert at the FX rate fetched on refresh.
- **Auto-refresh** — optionally re-fetch every 1/5/15 minutes while the page is open.

---

## How "live data" actually works (read this)

There is **no single affordable API that gives real-time data for every exchange on earth.** Real-time feeds for many venues require paid exchange licensing. What this app gives you, out of the box via [Twelve Data](https://twelvedata.com):

- Broad global coverage — US, LSE, Euronext, Xetra, TSX, ASX, India (NSE/BSE), Hong Kong, Tokyo, and many more.
- **Real-time where your plan/exchange allows; otherwise delayed or last-close.** The free tier is fine for personal tracking but is rate-limited and delayed for many markets.
- FX conversion for multi-currency portfolios.

The data layer is **provider-agnostic** — see [Switching providers](#switching-providers) to use Finnhub, Alpha Vantage, FMP, or a paid real-time plan.

---

## Security: why the API key is **not** in the frontend

If you put an API key in client-side code and push it to a public GitHub repo, **bots will scrape and abuse it within hours** — running up your bill or rate limits. So this project keeps the key on the server:

- The browser calls **your own** endpoints: `/api/quote` and `/api/fx`.
- A **serverless function** (`api/*.js` on Vercel, `netlify/functions/*` on Netlify) reads the key from an **environment variable** and calls the data provider. The key never reaches the browser.
- `.env` is git-ignored. **Never commit it.**

> ⚠️ **Plain GitHub Pages can't do this** — it serves static files only and can't keep a secret or run a function. Your code can live on GitHub, but deploy through **Vercel** or **Netlify** (both free, both connect directly to your GitHub repo) so the secret-keeping function runs.

---

## Run it locally (zero dependencies)

You only need **Node 18+** and a free API key.

```bash
# 1. Get a free key at https://twelvedata.com  (sign up → API Keys)

# 2. Configure
cp .env.example .env
#   then edit .env and paste your key into TWELVEDATA_API_KEY=

# 3. Start (no npm install needed — uses only Node's standard library)
node scripts/dev-server.js

# 4. Open http://localhost:3000
```

The local dev server serves the frontend **and** implements `/api/quote` + `/api/fx` using the same provider code as production.

---

## Deploy

### Option A — Vercel (recommended, simplest)

1. Push this repo to GitHub.
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import your GitHub repo.
3. Framework preset: **Other**. Leave build command empty; output directory `public` (already set in `vercel.json`).
4. **Project Settings → Environment Variables** → add `TWELVEDATA_API_KEY` = your key.
5. **Deploy.** Your `api/quote.js` and `api/fx.js` become serverless functions automatically.

### Option B — Netlify

1. Push this repo to GitHub.
2. [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project** → pick your repo.
3. Build settings come from `netlify.toml` (publish `public`, functions `netlify/functions`). No build command needed.
4. **Site settings → Environment variables** → add `TWELVEDATA_API_KEY`.
5. **Deploy.** The `[[redirects]]` map `/api/*` to the functions.

> After deploying, your site can live behind a custom domain or the platform's free subdomain.

---

## Using the app

- Click **Load example portfolio** to see it working, or **Clear all** and add your own.
- Enter **average cost in the instrument's native currency** (e.g. a US stock in USD). The app reads the price currency from the provider and converts to your display currency.
- **UK-listed stocks often quote in pence (GBX).** The backend converts pence to pounds where it can; if a price looks 100× off, enter it manually in the same unit as your average cost.
- For international symbols, use the format your provider expects. With Twelve Data you can often pass the plain ticker, or disambiguate via their [symbol search](https://twelvedata.com/stocks). Every price cell is editable, so you can always override.

---

## Switching providers

All vendor logic lives in **`lib/provider.js`**, which exposes two functions:

```js
getQuotes(symbols)  // -> [{ symbol, name, currency, price, percentChange, ... }]
getFx(pairs)        // -> [{ pair, rate }]
```

To use a different vendor (e.g. **Finnhub**, **Alpha Vantage**, **Financial Modeling Prep**, or a paid real-time plan), reimplement those two functions to call that API and return the same shape. Nothing else changes. Update the env var name accordingly.

**Enabling sector data:** Twelve Data's `/quote` doesn't include sector, so the sector donut is empty by default. To populate it, add a call to the provider's company-profile endpoint in `getQuotes` (this costs extra API credits) and set `sector` on each returned quote.

---

## Limits & costs

- **Twelve Data free tier** (at time of writing): ~8 requests/minute, ~800/day. Quotes are batched into one request, so a personal portfolio refresh is cheap. Check current limits on their site.
- Delayed vs real-time, and which exchanges are covered, depend on your plan.
- Auto-refresh respects these limits — don't set 1-minute refresh on a huge watchlist on the free tier.

---

## Optional: real scheduled updates / daily email

This app updates when **you** open it (and via auto-refresh while open). A browser page can't run on a schedule when closed. To get a true daily summary email you'd add:

1. A scheduled job — **Vercel Cron** or **Netlify Scheduled Functions** (or a GitHub Actions cron).
2. Persisted holdings — a small database (e.g. **Supabase**, **Upstash Redis**) instead of browser localStorage.
3. An email sender — **Resend** or **SendGrid**.

That's a reasonable next step; it's intentionally out of scope for this self-contained, no-database version.

---

## Project structure

```
anchor-portfolio/
├── public/              # frontend (static)
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── api/                 # Vercel serverless functions
│   ├── quote.js
│   └── fx.js
├── netlify/functions/   # Netlify functions (same logic, different signature)
│   ├── quote.js
│   └── fx.js
├── lib/
│   └── provider.js      # vendor abstraction — the only file that talks to the data API
├── scripts/
│   └── dev-server.js    # zero-dependency local server
├── .env.example
├── vercel.json
├── netlify.toml
├── package.json
└── README.md
```

---

## Disclaimer

Anchor is provided "as is" for personal, informational use. It is **not** financial, investment, tax, or legal advice, and nothing it displays is a recommendation to buy or sell any security. Market data may be delayed, incomplete, or inaccurate. Always verify figures with your broker or the source before acting. See `LICENSE`.

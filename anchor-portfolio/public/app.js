// app.js — Anchor portfolio tracker (browser)
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const PALETTE = ['#1C6E8C','#157F5B','#B0892F','#7A5C9E','#C2402A','#4C7A34','#2A4E7A','#A8763B','#5B8A8A','#9E5C7A','#3E6B4E','#806A9E'];
  const STORE_KEY = "anchor.v1";

  let state = {
    base: 'GBP', symbol: '£',
    holdings: [],
    fx: {},          // "USD->GBP": 0.79
    fxWarn: false,
    lastUpdated: null,
  };
  let uid = 1;
  let autoTimer = null;

  const EXAMPLE = [
    { ticker: 'AAPL', shares: 10, avgCost: 180, currency: 'USD' },
    { ticker: 'MSFT', shares: 5,  avgCost: 350, currency: 'USD' },
    { ticker: 'VUSA', shares: 20, avgCost: 75,  currency: 'GBP' },
    { ticker: 'SGLN', shares: 40, avgCost: 38,  currency: 'GBP' },
  ];

  function newRow(d) {
    return Object.assign({
      id: uid++, ticker: '', shares: 0, avgCost: 0, currency: state.base,
      price: null, name: '', sector: '', dayChangePct: null,
    }, d || {});
  }

  // ---------- persistence ----------
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        base: state.base, symbol: state.symbol,
        holdings: state.holdings.map(({ id, ...rest }) => rest),
      }));
    } catch (e) { /* storage may be unavailable; ignore */ }
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data.base) { state.base = data.base; state.symbol = data.symbol || '£'; }
      if (Array.isArray(data.holdings) && data.holdings.length) {
        state.holdings = data.holdings.map((d) => newRow(d));
        return true;
      }
    } catch (e) { /* ignore */ }
    return false;
  }

  // ---------- currency selector ----------
  $('currSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]'); if (!b) return;
    $('currSeg').querySelectorAll('button[data-c]').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    state.base = b.dataset.c; state.symbol = b.dataset.s;
    save(); recompute();
  });

  // ---------- auto-refresh selector ----------
  $('autoSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ms]'); if (!b) return;
    $('autoSeg').querySelectorAll('button').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    const ms = parseInt(b.dataset.ms, 10);
    if (ms > 0) { autoTimer = setInterval(fetchPrices, ms); fetchPrices(); }
  });

  // ---------- holdings table ----------
  function renderTable() {
    const tb = $('tbody');
    if (!state.holdings.length) {
      tb.innerHTML = `<tr><td colspan="8" class="empty">No holdings yet — add one, or load the example portfolio below.</td></tr>`;
      return;
    }
    tb.innerHTML = state.holdings.map((h) => {
      const conv = convert(1, h.currency, state.base);
      const valueBase = (h.price != null ? h.shares * h.price : 0) * conv;
      const plNative = h.price != null ? (h.price - h.avgCost) * h.shares : null;
      const plPct = (h.price != null && h.avgCost > 0) ? ((h.price - h.avgCost) / h.avgCost * 100) : null;
      const sub = [h.name, h.sector].filter(Boolean).join(' · ');
      const plCls = plNative == null ? '' : (plNative >= 0 ? 'pl-pos' : 'pl-neg');
      const plTxt = plNative == null ? '—'
        : `${fmtCur(plNative * conv)}<div class="meta ${plCls}">${plPct >= 0 ? '+' : ''}${plPct.toFixed(2)}%</div>`;
      return `<tr data-id="${h.id}">
        <td>
          <input class="tk" data-f="ticker" value="${escapeAttr(h.ticker)}" placeholder="TICKER" />
          ${sub ? `<div class="meta">${escapeHtml(sub)}</div>` : ''}
        </td>
        <td><input class="num" data-f="shares" type="number" step="any" value="${h.shares || ''}" placeholder="0"/></td>
        <td><input class="num" data-f="avgCost" type="number" step="any" value="${h.avgCost || ''}" placeholder="0"/></td>
        <td>
          <select data-f="currency">
            ${['GBP','USD','EUR','CAD','CHF','JPY','AUD','HKD','SGD','INR'].map((c) => `<option ${h.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </td>
        <td><input class="num" data-f="price" type="number" step="any" value="${h.price != null ? h.price : ''}" placeholder="—"/></td>
        <td class="num">${h.price != null ? fmtCur(valueBase) : '—'}</td>
        <td class="num">${plTxt}</td>
        <td><button class="rm" title="Remove">✕</button></td>
      </tr>`;
    }).join('');
  }

  // live edits → update state + recompute dashboard (keep input focus)
  $('tbody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    const h = state.holdings.find((x) => x.id == tr.dataset.id); if (!h) return;
    const f = e.target.dataset.f;
    if (f === 'ticker') h.ticker = e.target.value.toUpperCase();
    else if (f === 'currency') h.currency = e.target.value;
    else h[f] = e.target.value === '' ? (f === 'price' ? null : 0) : parseFloat(e.target.value);
    save(); recompute(false);
  });
  $('tbody').addEventListener('change', (e) => { if (e.target.dataset.f === 'currency') { save(); recompute(false); } });
  $('tbody').addEventListener('click', (e) => {
    if (e.target.classList.contains('rm')) {
      const tr = e.target.closest('tr');
      state.holdings = state.holdings.filter((x) => x.id != tr.dataset.id);
      save(); renderTable(); recompute();
    }
  });

  $('addBtn').addEventListener('click', () => { state.holdings.push(newRow()); save(); renderTable(); recompute(); });
  $('exBtn').addEventListener('click', () => {
    state.holdings = EXAMPLE.map((d) => newRow(d)); state.fx = {}; state.lastUpdated = null;
    $('asof').textContent = '— example loaded, refresh for prices —';
    save(); renderTable(); recompute();
  });
  $('clearBtn').addEventListener('click', () => {
    state.holdings = []; state.fx = {};
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    renderTable(); recompute();
  });

  // ---------- FX / conversion ----------
  function convert(amt, from, to) {
    if (from === to) return amt;
    const k = from + '->' + to, kr = to + '->' + from;
    if (state.fx[k] != null) return amt * state.fx[k];
    if (state.fx[kr] != null) return amt / state.fx[kr];
    state.fxWarn = true;
    return amt; // fallback 1:1, flagged in UI
  }

  // ---------- maths ----------
  function computeTotals() {
    let value = 0, cost = 0;
    state.holdings.forEach((h) => {
      const conv = convert(1, h.currency, state.base);
      if (h.price != null) value += h.shares * h.price * conv;
      cost += h.shares * h.avgCost * conv;
    });
    return { value, cost };
  }

  function fmtCur(n) {
    if (n == null || !isFinite(n)) n = 0;
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: state.base, maximumFractionDigits: Math.abs(n) < 100 ? 2 : 0 }).format(n);
  }
  function fmtPct(n) { return (n >= 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }
  function escapeAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;'); }

  // ---------- render dashboard ----------
  function recompute(rerenderTable = true) {
    if (rerenderTable) renderTable();
    state.fxWarn = false;
    const priced = state.holdings.filter((h) => h.price != null && h.shares > 0);
    const { value, cost } = computeTotals();
    const pl = value - cost, plPct = cost > 0 ? pl / cost * 100 : 0;

    let dayVal = 0, haveDay = false;
    priced.forEach((h) => {
      if (h.dayChangePct != null) {
        haveDay = true;
        const conv = convert(1, h.currency, state.base);
        const v = h.shares * h.price * conv;
        dayVal += v * (h.dayChangePct / 100) / (1 + h.dayChangePct / 100);
      }
    });
    let best = null, worst = null;
    priced.forEach((h) => {
      if (h.avgCost > 0) {
        const p = (h.price - h.avgCost) / h.avgCost * 100;
        if (best == null || p > best.p) best = { t: h.ticker, p };
        if (worst == null || p < worst.p) worst = { t: h.ticker, p };
      }
    });

    $('stats').innerHTML = `
      <div class="stat"><div class="k">Portfolio value</div>
        <div class="v num">${state.holdings.length ? fmtCur(value) : '—'}</div>
        <div class="d">${priced.length} of ${state.holdings.length} holdings priced</div></div>
      <div class="stat"><div class="k">Total invested</div>
        <div class="v num">${state.holdings.length ? fmtCur(cost) : '—'}</div>
        <div class="d">your cost basis${state.fxWarn ? '<span class="warnchip">FX missing</span>' : ''}</div></div>
      <div class="stat"><div class="k">Total profit / loss</div>
        <div class="v num" style="color:${pl >= 0 ? 'var(--gain)' : 'var(--loss)'}">${state.holdings.length ? fmtCur(pl) : '—'}</div>
        <div class="d" style="color:${pl >= 0 ? 'var(--gain)' : 'var(--loss)'}">${state.holdings.length ? fmtPct(plPct) : ''}</div></div>
      <div class="stat"><div class="k">${haveDay ? 'Change today' : 'Best / worst'}</div>
        ${haveDay
          ? `<div class="v num" style="color:${dayVal >= 0 ? 'var(--gain)' : 'var(--loss)'}">${fmtCur(dayVal)}</div><div class="d">since previous close</div>`
          : `<div class="v" style="font-size:18px">${best ? best.t + ' ' + fmtPct(best.p) : '—'}</div><div class="d">${worst ? 'worst ' + worst.t + ' ' + fmtPct(worst.p) : 'price to compare'}</div>`}
      </div>`;

    renderAllocation(priced, value);
    renderSector(priced, value);
    renderConcentration(priced, value);
    renderObservations(priced, value, cost, pl, plPct);
  }

  function renderAllocation(priced, total) {
    const host = $('alloc');
    if (!priced.length) { host.innerHTML = `<div class="empty">Add holdings and refresh to see allocation.</div>`; $('allocSub').textContent = ''; return; }
    const rows = priced.map((h) => {
      const conv = convert(1, h.currency, state.base);
      return { t: h.ticker, v: h.shares * h.price * conv };
    }).sort((a, b) => b.v - a.v);
    $('allocSub').textContent = `${rows.length} positions`;
    host.innerHTML = rows.map((r, i) => {
      const pc = total > 0 ? r.v / total * 100 : 0; const col = PALETTE[i % PALETTE.length];
      return `<div class="arow">
        <div class="atop"><span class="an"><span class="swatch" style="background:${col}"></span>${escapeHtml(r.t)}</span>
          <span class="av num">${pc.toFixed(1)}% · ${fmtCur(r.v)}</span></div>
        <div class="track"><div class="fill" style="width:${pc}%;background:${col}"></div></div>
      </div>`;
    }).join('');
  }

  function renderSector(priced, total) {
    const host = $('sector');
    const withSec = priced.filter((h) => h.sector);
    if (!withSec.length) {
      host.innerHTML = `<div class="empty">No sector data from the current provider endpoint. You can enable profile lookups (see README) or this stays hidden.</div>`;
      return;
    }
    const map = {};
    priced.forEach((h) => {
      const conv = convert(1, h.currency, state.base); const v = h.shares * h.price * conv;
      const s = h.sector || 'Unclassified'; map[s] = (map[s] || 0) + v;
    });
    const arr = Object.entries(map).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
    const sum = arr.reduce((a, b) => a + b.v, 0) || 1;
    const cx = 70, cy = 70, r = 58, rin = 36; let ang = -90; let paths = '';
    arr.forEach((s, i) => {
      const frac = s.v / sum; const a2 = ang + frac * 360;
      paths += `<path d="${arc(cx, cy, r, rin, ang, a2)}" fill="${PALETTE[i % PALETTE.length]}"/>`; ang = a2;
    });
    const legend = arr.map((s, i) => `<div class="li"><span class="nm"><span class="swatch" style="background:${PALETTE[i % PALETTE.length]}"></span>${escapeHtml(s.k)}</span><span class="pc num">${(s.v / sum * 100).toFixed(1)}%</span></div>`).join('');
    host.innerHTML = `<div class="donut-wrap"><svg width="140" height="140" viewBox="0 0 140 140">${paths}</svg><div class="legend">${legend}</div></div>`;
  }

  function arc(cx, cy, r, rin, a1, a2) {
    const p = (cx, cy, r, a) => { const rad = a * Math.PI / 180; return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]; };
    const large = (a2 - a1) > 180 ? 1 : 0;
    const [x1, y1] = p(cx, cy, r, a1), [x2, y2] = p(cx, cy, r, a2);
    const [x3, y3] = p(cx, cy, rin, a2), [x4, y4] = p(cx, cy, rin, a1);
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${rin} ${rin} 0 ${large} 0 ${x4} ${y4} Z`;
  }

  function renderConcentration(priced, total) {
    const host = $('conc');
    if (!priced.length || total <= 0) { host.innerHTML = `<div class="empty" style="grid-column:1/-1">Add priced holdings to assess concentration.</div>`; return; }
    const w = priced.map((h) => { const conv = convert(1, h.currency, state.base); return h.shares * h.price * conv / total; }).sort((a, b) => b - a);
    const largest = w[0] * 100;
    const top3 = (w.slice(0, 3).reduce((a, b) => a + b, 0)) * 100;
    const hhi = w.reduce((a, b) => a + b * b, 0);
    let lbl, cls;
    if (hhi < 0.15) { lbl = 'Well diversified'; cls = 'good'; }
    else if (hhi < 0.25) { lbl = 'Moderately concentrated'; cls = 'mid'; }
    else { lbl = 'Highly concentrated'; cls = 'high'; }
    const lcls = largest > 25 ? 'high' : (largest > 15 ? 'mid' : 'good');
    host.innerHTML = `
      <div class="cstat"><div class="ck">Largest position</div><div class="cv num">${largest.toFixed(1)}%</div>
        <span class="pill ${lcls}">${largest > 25 ? 'heavy' : largest > 15 ? 'sizeable' : 'balanced'}</span></div>
      <div class="cstat"><div class="ck">Top 3 holdings</div><div class="cv num">${top3.toFixed(1)}%</div>
        <span class="pill ${top3 > 60 ? 'high' : top3 > 45 ? 'mid' : 'good'}">of portfolio</span></div>
      <div class="cstat"><div class="ck">Holdings priced</div><div class="cv num">${priced.length}</div>
        <span class="pill ${priced.length >= 10 ? 'good' : priced.length >= 5 ? 'mid' : 'high'}">${priced.length >= 10 ? 'broad' : priced.length >= 5 ? 'modest' : 'narrow'}</span></div>
      <div class="cstat"><div class="ck">Diversification (HHI)</div><div class="cv num">${hhi.toFixed(3)}</div>
        <span class="pill ${cls}">${lbl}</span></div>`;
  }

  function renderObservations(priced, value, cost, pl, plPct) {
    const host = $('obs'); const o = [];
    if (!priced.length) { host.innerHTML = `<li class="muted">Add holdings and refresh prices to generate observations.</li>`; return; }
    const total = value;
    const w = priced.map((h) => { const conv = convert(1, h.currency, state.base); return { t: h.ticker, f: h.shares * h.price * conv / total }; }).sort((a, b) => b.f - a.f);
    if (w[0]) o.push(`Your largest holding, <b>${escapeHtml(w[0].t)}</b>, is <b>${(w[0].f * 100).toFixed(1)}%</b> of the portfolio${w[0].f > 0.25 ? ' — a heavy single-stock weighting, which concentrates risk.' : '.'}`);
    if (w.length >= 3) { const top3 = w.slice(0, 3).reduce((a, b) => a + b.f, 0) * 100; o.push(`Your top three positions make up <b>${top3.toFixed(1)}%</b> of value.`); }
    o.push(`Overall you're ${pl >= 0 ? 'up' : 'down'} <b>${fmtPct(plPct)}</b> (${fmtCur(pl)}) against your cost basis${pl < 0 ? ' — paper losses only become real if you sell.' : '.'}`);
    const ccys = [...new Set(priced.map((h) => h.currency))];
    if (ccys.length > 1) o.push(`You hold <b>${ccys.length} currencies</b> (${ccys.join(', ')}); converted at today's FX, so exchange-rate moves affect totals independently of share prices.`);
    if (priced.length < 5) o.push(`With ${priced.length} priced holding${priced.length === 1 ? '' : 's'}, a single position has a large effect on returns — broad diversification typically reduces that swing.`);
    if (state.holdings.length > priced.length) o.push(`${state.holdings.length - priced.length} holding(s) have no price yet — refresh, or type a price in, to include them.`);
    host.innerHTML = o.map((x) => `<li>${x}</li>`).join('');
  }

  // ---------- price fetch via backend API ----------
  async function apiGet(path) {
    const res = await fetch(path);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || ('HTTP ' + res.status));
    return json;
  }

  async function fetchPrices() {
    const tickers = state.holdings.filter((h) => h.ticker.trim());
    if (!tickers.length) { setStatus('Add a ticker first.'); return; }
    setLoading(true); setStatus('Fetching latest prices…');
    try {
      const symbols = [...new Set(tickers.map((h) => h.ticker.trim()))].join(',');
      const q = await apiGet('/api/quote?symbols=' + encodeURIComponent(symbols));
      applyQuotes(q.quotes || []);

      // FX for any non-base currencies present after applying quotes
      const ccys = [...new Set(state.holdings.map((h) => h.currency))].filter((c) => c && c !== state.base);
      if (ccys.length) {
        const pairs = ccys.map((c) => `${c}/${state.base}`).join(',');
        try {
          const f = await apiGet('/api/fx?pairs=' + encodeURIComponent(pairs));
          state.fx = {};
          (f.rates || []).forEach((r) => { if (r.rate != null) state.fx[r.pair.replace('/', '->')] = r.rate; });
        } catch (e) { /* keep going; convert() flags missing FX */ }
      } else {
        state.fx = {};
      }

      state.lastUpdated = new Date();
      $('asof').textContent = state.lastUpdated.toLocaleString() + ' · delayed / last-close';
      const found = (q.quotes || []).filter((x) => x.price != null).length;
      const missing = (q.quotes || []).filter((x) => x.error).map((x) => x.symbol).filter(Boolean);
      setStatus(`Updated ${found}/${tickers.length} prices${missing.length ? ' · not found: ' + missing.join(', ') : ''}.`);
    } catch (e) {
      setStatus("Couldn't fetch — check your API key / network, or type prices in. (" + (e.message || e) + ')');
    } finally {
      setLoading(false);
      save(); renderTable(); recompute();
    }
  }

  function applyQuotes(quotes) {
    quotes.forEach((q) => {
      const h = state.holdings.find((x) => x.ticker.toUpperCase() === String(q.symbol || '').toUpperCase());
      if (!h) return;
      if (q.price != null && isFinite(q.price)) h.price = +q.price;
      if (q.name) h.name = q.name;
      if (q.currency) h.currency = q.currency;
      if (q.sector) h.sector = q.sector; // present only if provider supplies it
      h.dayChangePct = (q.percentChange != null && isFinite(q.percentChange)) ? +q.percentChange : null;
    });
  }

  function setLoading(on) {
    const btn = $('refreshBtn');
    btn.disabled = on;
    const icon = $('rIcon');
    if (on) { icon.outerHTML = '<span class="spin" id="rIcon"></span>'; }
    else { icon.outerHTML = '<span id="rIcon">↻</span>'; }
  }
  function setStatus(s) { $('status').textContent = s; }

  // ---------- init ----------
  $('refreshBtn').addEventListener('click', fetchPrices);
  // reflect persisted base currency in the selector
  function syncCurrencyButtons() {
    $('currSeg').querySelectorAll('button[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c === state.base));
  }

  if (!load()) {
    state.holdings = EXAMPLE.map((d) => newRow(d));
  }
  syncCurrencyButtons();
  renderTable();
  recompute();
})();

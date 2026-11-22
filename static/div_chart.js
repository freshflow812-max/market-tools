// График «цена и дивидендные гэпы» для Telegram с пунктиром от cum-дня до закрытия.
// Запуск: node div_chart.js <ticker.json> <out.png> [лет=3]
const fs = require('fs');
const { chromium, request } = require('playwright');

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (x, d) => x.toFixed(d).replace('.', ',');

async function closes(secid, from) {
  const api = await request.newContext({ ignoreHTTPSErrors: true });
  const out = [];
  try {
    for (let start = 0; ; start += 100) {
      let d;
      for (let i = 0; ; i++) {
        try {
          const r = await api.get(`https://iss.moex.com/iss/history/engines/stock/markets/shares/boards/TQBR/securities/${secid}.json?iss.meta=off&from=${from}&start=${start}&history.columns=TRADEDATE,CLOSE`, { timeout: 30000 });
          d = await r.json();
          break;
        } catch (e) {
          if (i >= 4) throw e;
          await new Promise(res => setTimeout(res, 3000 * (i + 1)));
        }
      }
      out.push(...d.history.data.filter(r => r[1] !== null));
      if (d.history.data.length < 100) return out;
    }
  } finally { await api.dispose(); }
}

function svg(t, prices) {
  const W = 1200, H = 560, L = 70, R = 24, T = 96, B = 56;
  const ys = prices.map(p => p[1]);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const x = i => L + i * (W - L - R) / (prices.length - 1);
  const y = v => T + (hi - v) * (H - T - B) / (hi - lo);
  const idx = new Map(prices.map((p, i) => [p[0], i]));
  const path = prices.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(' ');
  let grid = '';
  for (let k = 0; k <= 4; k++) {
    const v = lo + (hi - lo) * k / 4;
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 10}" y="${y(v) + 5}" class="ax" text-anchor="end">${num(v, v >= 100 ? 0 : 2)}</text>`;
  }
  let lastMonth = '';
  prices.forEach((p, i) => {
    const m = p[0].slice(0, 7);
    if (m !== lastMonth && (p[0].slice(5, 7) === '01' || p[0].slice(5, 7) === '07')) {
      grid += `<text x="${x(i)}" y="${H - B + 24}" class="ax" text-anchor="middle">${MONTHS[+p[0].slice(5, 7) - 1]} ${p[0].slice(0, 4)}</text>`;
    }
    lastMonth = m;
  });
  let marks = '';
  for (const e of t.events) {
    if (idx.has(e.cum_date)) {
      const i = idx.get(e.cum_date);
      if (e.closed && idx.has(e.close_date)) {
        const j = idx.get(e.close_date);
        marks += `<line x1="${x(i)}" x2="${x(j)}" y1="${y(e.close_before)}" y2="${y(e.close_before)}" class="span"/>`;
        marks += `<path d="M${x(j)} ${y(prices[j][1]) - 9} l8 14 h-16 z" class="ok"/>`;
      } else if (!e.closed) {
        marks += `<line x1="${x(i)}" x2="${W - R}" y1="${y(e.close_before)}" y2="${y(e.close_before)}" class="open"/>`;
      }
      marks += `<circle cx="${x(i)}" cy="${y(e.close_before)}" r="6" class="cum"/>`;
    }
  }
  const s = t.summary;
  const sub = `Гэп закрывался в ${s.closed} из ${s.events} случаев (${num(s.close_rate, 0)}%)` +
    (s.median_days != null ? `, медиана — ${num(s.median_days, 0)} дн.` : '') +
    (s.avg_gap_pct != null ? ` Средний гэп ${num(s.avg_gap_pct, 1)}%` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>
.bg{fill:url(#scr)}.h{font:600 28px "Unbounded","Golos Text",sans-serif;fill:#e4ecf7}
.sub{font:20px "Golos Text",sans-serif;fill:#93a4bc}.ax{font:16px "JetBrains Mono",ui-monospace,monospace;fill:#93a4bc}
.g{stroke:#17325a;stroke-width:1.5}.line{fill:none;stroke:#4fa8ff;stroke-width:3;filter:url(#glow)}
.cum{fill:#e0a54a;stroke:#050a14;stroke-width:2}.ok{fill:#45c486}
.span{stroke:#45c486;stroke-width:1.5;stroke-dasharray:4 4;opacity:.7}.open{stroke:#e0a54a;stroke-width:1.5;stroke-dasharray:4 4;opacity:.7}
.lg{font:17px "Golos Text",sans-serif;fill:#93a4bc}
</style><defs><radialGradient id="scr" cx="65%" cy="40%" r="75%"><stop offset="0" stop-color="#0c2140"/><stop offset="1" stop-color="#050a14"/></radialGradient>
<filter id="glow" x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="${W}" height="${H}" class="bg"/><g opacity=".5">${Array.from({ length: Math.ceil(W / 80) + 1 }, (_, i) => `<line x1="${i * 80}" x2="${i * 80}" y1="0" y2="${H}" class="g"/>`).join("")}${Array.from({ length: Math.ceil(H / 80) + 1 }, (_, i) => `<line x1="0" x2="${W}" y1="${i * 80}" y2="${i * 80}" class="g"/>`).join("")}</g>
<text x="${L}" y="44" class="h">${esc(t.security.name)} (${esc(t.security.secid)}): цена и дивидендные гэпы</text>
<text x="${L}" y="76" class="sub">${esc(sub)}</text>
${grid}<path d="${path}" class="line"/>${marks}
<circle cx="${W - 520}" cy="${H - 14}" r="6" class="cum"/><text x="${W - 506}" y="${H - 8}" class="lg">последний день с дивидендом</text>
<path d="M${W - 230} ${H - 23} l8 14 h-16 z" class="ok"/><text x="${W - 214}" y="${H - 8}" class="lg">гэп закрыт</text>
</svg>`;
}

(async () => {
  const [tickerPath, out, years = '3'] = process.argv.slice(2);
  if (!tickerPath || !out) throw new Error('usage: node div_chart.js <ticker.json> <out.png> [лет]');
  const t = JSON.parse(fs.readFileSync(tickerPath, 'utf8'));
  const from = new Date(Date.now() - +years * 365.25 * 864e5).toISOString().slice(0, 10);
  const prices = await closes(t.security.secid, from);
  if (prices.length < 20) throw new Error('мало истории цен');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 560 }, deviceScaleFactor: 1.5 });
    await page.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;600&family=JetBrains+Mono:wght@500&family=Unbounded:wght@600&display=swap"></head><body style="margin:0">${svg(t, prices)}</body></html>`, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.locator('svg').screenshot({ path: out });
  } finally { await browser.close(); }
  console.log(`${out}: ${prices.length} дней, событий ${t.events.length}`);
})().catch(e => { console.error('ERR', String(e && e.message || e).split('\n')[0]); process.exit(1); });

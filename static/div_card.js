// Карточка «последний день с дивидендом» с графиком из div_chart.js.
// Запуск: node div_card.js <card.json> <chart.png> <out.png>
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (x, d) => Number(x).toFixed(d).replace('.', ',');

(async () => {
  const [cardPath, chartPath, out] = process.argv.slice(2);
  if (!cardPath || !chartPath || !out) throw new Error('usage: node div_card.js <card.json> <chart.png> <out.png>');
  const c = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
  const chart = 'data:image/png;base64,' + fs.readFileSync(path.resolve(chartPath)).toString('base64');
  const g = c.gap || {};
  const tile = (label, value, tone) => `<div class="t${tone ? ' ' + tone : ''}"><span class="l">${esc(label)}</span><span class="v">${esc(value)}</span></div>`;
  const tiles = [tile('Дивиденд', c.perShare), c.yield ? tile('Доходность', c.yield, 'hi') : '', tile('Отсечка', c.record)].join('');
  const gapParts = g.events ? [`закрывался в ${g.closed} из ${g.events}` + (g.rate != null ? ` (${num(g.rate, 0)}%)` : ''),
    g.within30 != null ? `за 30 дн — ${num(g.within30, 0)}%` : '', g.median != null ? `медиана ${num(g.median, 0)} дн` : '',
    g.avg != null ? `средний гэп ${num(g.avg, 1)}%` : ''].filter(Boolean).join(' · ') : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;700&family=JetBrains+Mono:wght@400;700&display=swap"><style>
body{margin:0;background:#050a14;font-family:"Golos Text",-apple-system,"Segoe UI",Roboto,sans-serif;color:#e4ecf7}
.wrap{width:1200px;box-sizing:border-box;background:#050a14}
.top{padding:30px 40px 24px;background-image:radial-gradient(700px 300px at 25% 0%,#0c2140,#050a14 80%);display:grid;grid-template-columns:1fr 300px;gap:24px;align-items:start}
.k{font:700 14px "JetBrains Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:#4fa8ff}
.d{font-size:15px;color:#93a4bc;margin-top:6px}
h1{margin:14px 0 4px;font-size:46px;line-height:1.05}h1 small{font:400 20px "JetBrains Mono",monospace;color:#93a4bc;margin-left:12px}
.tiles{display:flex;gap:10px;margin-top:16px}
.t{background:rgba(12,33,64,.8);border:1px solid #17325a;border-radius:10px;padding:10px 16px;display:flex;flex-direction:column;gap:4px;min-width:150px}
.t .l{font-size:13px;color:#93a4bc}.t .v{font:700 26px "JetBrains Mono",monospace;font-variant-numeric:tabular-nums}
.t.hi{border-color:#4fa8ff}.t.hi .v{color:#4fa8ff}
.gap{margin-top:14px;font-size:16px;color:#dcefff}.gap b{color:#45c486}
.hero{background:rgba(224,165,74,.12);border:2px solid #e0a54a;border-radius:14px;padding:18px 20px;text-align:center}
.hero .l{font-size:15px;color:#e0a54a;font-weight:700;letter-spacing:.04em}
.hero .v{font:700 64px "JetBrains Mono",monospace;line-height:1.1;margin-top:6px}
.hero .s{font-size:20px;color:#e0a54a;font-weight:700}
.cw{overflow:hidden;border-top:1px solid #17325a}.chart{display:block;width:1200px;margin-top:-86px}
</style></head><body><div class="wrap">
<div class="top"><div>
<div class="k">💰 Дивиденды · последний день с правом</div><div class="d">${esc(c.date)}</div>
<h1>${esc(c.company)}<small>${esc(c.ticker)}</small></h1>
<div class="tiles">${tiles}</div>
${gapParts ? `<div class="gap"><b>⏳ Гэп:</b> ${esc(gapParts)}</div>` : ''}
</div><div class="hero"><div class="l">Последний день с дивидендом</div><div class="v">${esc(c.lastDay)}</div><div class="s">${esc(c.when)}</div></div></div>
<div class="cw"><img class="chart" src="${chart}"></div>
</div></body></html>`;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1.5 });
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.locator('.wrap').screenshot({ path: out });
  } finally { await browser.close(); }
  console.log(out);
})().catch(e => { console.error('ERR', String(e && e.message || e).split('\n')[0]); process.exit(1); });

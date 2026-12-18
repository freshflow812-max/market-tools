(() => {
  'use strict';

  const CSV_URLS = [
    '../data/macro-map/history/moex-index-closes-2026-01-01_2026-12-18.csv',
    'https://raw.githubusercontent.com/freshflow812-max/market-tools/perplexity/macro-map-2026-12-18/data/macro-map/history/moex-index-closes-2026-01-01_2026-12-18.csv',
  ];
  const SERIES = [
    { id: 'LQDT', name: 'Денежный рынок', color: '#72dfd1' },
    { id: 'RGBITR', name: 'ОФЗ', color: '#8aa7ff' },
    { id: 'RUCBTRNS', name: 'Корпоративные облигации', color: '#c4a3ff' },
    { id: 'RUCEU', name: 'Валютные облигации', color: '#efc778' },
    { id: 'MCFTR', name: 'Акции РФ', color: '#7eb5f5' },
  ];
  const PERIODS = [
    { id: 'month', label: 'Месяц', months: 1 },
    { id: 'quarter', label: 'Квартал', months: 3 },
    { id: 'year', label: 'Год', months: null },
  ];
  const W = 800, H = 320, L = 52, R = 16, T = 14, B = 30;
  const state = { rows: [], period: 'month', hidden: new Set() };

  const fmtPct = (v) => v.toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'always' }) + '%';
  const fmtDate = (iso) => iso.split('-').reverse().join('.');
  const shortDate = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7);
  const toTime = (iso) => Date.parse(iso + 'T00:00:00Z');

  const css = `
    .chart-section{margin-top:56px}
    .chart-card{padding:24px;border:1px solid rgba(255,255,255,.1);border-radius:24px;background:rgba(255,255,255,.04)}
    .chart-head{display:flex;flex-wrap:wrap;gap:16px;justify-content:space-between;align-items:flex-end;margin-bottom:18px}
    .chart-periods{display:flex;gap:6px}
    .chart-periods button,.chart-legend button{font:inherit;color:inherit;cursor:pointer;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);border-radius:999px;padding:7px 14px}
    .chart-periods button.is-active{background:rgba(114,223,209,.16);border-color:rgba(114,223,209,.6)}
    .chart-plot{position:relative}
    .chart-plot svg{width:100%;height:auto;display:block;touch-action:pan-y}
    .chart-grid{stroke:rgba(255,255,255,.08)}
    .chart-zero{stroke:rgba(255,255,255,.28)}
    .chart-axis{fill:rgba(255,255,255,.55);font-size:11px}
    .chart-line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
    .chart-cursor{stroke:rgba(255,255,255,.35)}
    .chart-tip{display:none;position:absolute;top:6px;pointer-events:none;padding:10px 12px;border-radius:12px;background:rgba(8,17,31,.94);border:1px solid rgba(255,255,255,.16);font-size:12px;line-height:1.6;white-space:nowrap;transform:translateX(12px)}
    .chart-tip.flip{transform:translateX(calc(-100% - 12px))}
    .chart-tip span{display:block}
    .chart-tip i,.chart-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px}
    .chart-legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
    .chart-legend button.is-off{opacity:.4}
    .chart-note{margin:14px 0 0;font-size:12px;color:rgba(255,255,255,.55)}
  `;

  function parseCsv(text) {
    const lines = text.trim().split('\n');
    const head = lines.shift().trim().split(',');
    return lines.map((line) => {
      const cells = line.trim().split(',');
      const row = { date: cells[0], t: toTime(cells[0]), v: {} };
      let has = false;
      head.slice(1).forEach((id, i) => {
        const raw = cells[i + 1];
        const num = raw === undefined || raw === '' ? null : Number(raw);
        row.v[id] = Number.isFinite(num) ? num : null;
        if (row.v[id] !== null) has = true;
      });
      return has ? row : null;
    }).filter(Boolean);
  }

  function windowRows() {
    const rows = state.rows;
    const period = PERIODS.find((p) => p.id === state.period);
    if (!period.months || !rows.length) return rows;
    const start = new Date(rows[rows.length - 1].t);
    start.setUTCMonth(start.getUTCMonth() - period.months);
    return rows.filter((r) => r.t >= start.getTime());
  }

  function niceTicks(min, max) {
    const raw = Math.max((max - min) / 4, 0.1);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].find((m) => m * mag >= raw) * mag;
    const ticks = [];
    for (let v = Math.floor(min / step) * step; v <= Math.ceil(max / step) * step + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
    return ticks;
  }

  function render(root) {
    const rows = windowRows();
    const series = SERIES.map((s) => {
      const base = rows.map((r) => r.v[s.id]).find((v) => v !== null && v !== undefined);
      const pts = base ? rows.filter((r) => r.v[s.id] !== null).map((r) => ({ t: r.t, date: r.date, pct: r.v[s.id] / base * 100 - 100 })) : [];
      return Object.assign({}, s, { pts, last: pts.length ? pts[pts.length - 1].pct : null });
    });
    const visible = series.filter((s) => !state.hidden.has(s.id) && s.pts.length);
    const first = rows[0], last = rows[rows.length - 1];
    root.querySelector('.chart-periods').innerHTML = PERIODS.map((p) => `<button type='button' data-period='${p.id}' class='${p.id === state.period ? 'is-active' : ''}'>${p.label}</button>`).join('');
    root.querySelector('.chart-legend').innerHTML = series.map((s) => `<button type='button' data-series='${s.id}' class='${state.hidden.has(s.id) ? 'is-off' : ''}'><i style='background:${s.color}'></i>${s.name}${s.last === null ? '' : ' · ' + fmtPct(s.last)}</button>`).join('');
    root.querySelector('.chart-note').textContent = `Изменение значения индекса с начала периода (${fmtDate(first.date)} — ${fmtDate(last.date)}). Доходность индекса, не портфеля. Источник: MOEX ISS, закрытие основной сессии.`;
    const plot = root.querySelector('.chart-plot');
    if (!visible.length || rows.length < 2) {
      plot.innerHTML = `<p class='chart-note'>Недостаточно данных для графика.</p>`;
      return;
    }
    const all = visible.flatMap((s) => s.pts.map((p) => p.pct));
    const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    const t0 = rows[0].t, t1 = rows[rows.length - 1].t;
    const x = (t) => L + (t - t0) / (t1 - t0) * (W - L - R);
    const y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
    const grid = ticks.map((v) => `<line class='${v === 0 ? 'chart-zero' : 'chart-grid'}' x1='${L}' x2='${W - R}' y1='${y(v).toFixed(1)}' y2='${y(v).toFixed(1)}'/><text class='chart-axis' x='${L - 8}' y='${(y(v) + 4).toFixed(1)}' text-anchor='end'>${fmtPct(v).replace('+0,0%', '0%')}</text>`).join('');
    const xl = [0, 1, 2, 3, 4].map((i) => {
      const t = t0 + i * (t1 - t0) / 4;
      return `<text class='chart-axis' x='${x(t).toFixed(1)}' y='${H - 8}' text-anchor='${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}'>${shortDate(new Date(t).toISOString().slice(0, 10))}</text>`;
    }).join('');
    const lines = visible.map((s) => `<path class='chart-line' stroke='${s.color}' d='${s.pts.map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.pct).toFixed(1)).join(' ')}'/>`).join('');
    plot.innerHTML = `<svg viewBox='0 0 ${W} ${H}' role='img' aria-label='График изменения индексов с начала периода'>${grid}${xl}${lines}<line class='chart-cursor' y1='${T}' y2='${H - B}' style='display:none'/></svg><div class='chart-tip'></div>`;
    const svg = plot.querySelector('svg'), cursor = plot.querySelector('.chart-cursor'), tip = plot.querySelector('.chart-tip');
    svg.addEventListener('pointermove', (e) => {
      const rect = svg.getBoundingClientRect();
      const t = t0 + ((e.clientX - rect.left) / rect.width * W - L) / (W - L - R) * (t1 - t0);
      let best = rows[0];
      rows.forEach((r) => { if (Math.abs(r.t - t) < Math.abs(best.t - t)) best = r; });
      const cx = x(best.t);
      cursor.setAttribute('x1', cx);
      cursor.setAttribute('x2', cx);
      cursor.style.display = '';
      tip.innerHTML = '<b>' + fmtDate(best.date) + '</b>' + visible.map((s) => {
        const p = s.pts.find((q) => q.date === best.date);
        return p ? `<span><i style='background:${s.color}'></i>${s.name} ${fmtPct(p.pct)}</span>` : '';
      }).join('');
      tip.style.display = 'block';
      tip.style.left = (cx / W * 100) + '%';
      tip.classList.toggle('flip', cx / W > 0.6);
    });
    svg.addEventListener('pointerleave', () => { cursor.style.display = 'none'; tip.style.display = 'none'; });
  }

  async function loadCsv() {
    for (const url of CSV_URLS) {
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (response.ok) return parseCsv(await response.text());
      } catch (_) { /* следующий источник */ }
    }
    throw new Error('не удалось загрузить историю цен');
  }

  async function init() {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    const root = document.createElement('section');
    root.className = 'chart-section';
    root.setAttribute('aria-labelledby', 'chart-title');
    root.innerHTML = `<div class='chart-card'>
      <div class='chart-head'>
        <div><p class='section-kicker'>ДИНАМИКА ИНДЕКСОВ</p><h2 id='chart-title'>Графики классов активов</h2></div>
        <div class='chart-periods'></div>
      </div>
      <div class='chart-plot'><p class='chart-note'>Загрузка…</p></div>
      <div class='chart-legend'></div>
      <p class='chart-note'></p>
    </div>`;
    const anchor = document.querySelector('.rate-section') || document.querySelector('main');
    if (anchor.classList.contains('rate-section')) anchor.after(root); else anchor.append(root);
    try {
      state.rows = await loadCsv();
      render(root);
    } catch (error) {
      root.querySelector('.chart-plot').innerHTML = `<p class='chart-note'>Графики недоступны: ${error.message}.</p>`;
      return;
    }
    root.addEventListener('click', (event) => {
      const period = event.target.closest('[data-period]');
      const item = event.target.closest('[data-series]');
      if (period) state.period = period.dataset.period;
      if (item) {
        const id = item.dataset.series;
        if (state.hidden.has(id)) state.hidden.delete(id); else state.hidden.add(id);
      }
      if (period || item) render(root);
    });
  }

  init();
})();

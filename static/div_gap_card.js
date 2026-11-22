const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const [file, ticker, out] = process.argv.slice(2);
  if (!file || !ticker || !out) throw new Error('usage: node div_gap_card.js <page.html> <ticker> <out.png>');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1.5 });
    await page.goto('file://' + path.resolve(file), { waitUntil: 'networkidle', timeout: 60000 });
    await page.evaluate(ticker => { location.hash = ticker; }, ticker);
    await page.waitForFunction(t => document.querySelector('#tk-title')?.textContent.includes(t), ticker, { timeout: 30000 });
    await page.locator('#view-ticker').screenshot({ path: out });
    console.log(`${out}: ${ticker}`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(String(error).split('\n')[0]); process.exit(1); });

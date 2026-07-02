require('dotenv').config();
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(process.env.ATHUS_URL, { waitUntil: 'networkidle' });

  await page.screenshot({ path: 'scratch/login-page.png', fullPage: true });

  const fields = await page.$$eval('input, button, form', (els) =>
    els.map((el) => ({
      tag: el.tagName,
      type: el.type || null,
      name: el.name || null,
      id: el.id || null,
      placeholder: el.placeholder || null,
      action: el.action || null,
    }))
  );

  console.log(JSON.stringify(fields, null, 2));
  console.log('URL final:', page.url());

  await browser.close();
})();

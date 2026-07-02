const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  await page.waitForFunction(() => document.getElementById('turmaSelect').options.length > 1, { timeout: 10000 });
  console.log('Last sync text:', await page.$eval('#lastSync', (el) => el.textContent));

  await page.selectOption('#turmaSelect', 'TODAS');
  await page.click('#buscarBtn');
  await page.waitForSelector('.turma-header', { timeout: 10000 });
  const count = await page.$$eval('.turma-header', (els) => els.length);
  console.log('Turmas renderizadas (todas):', count);

  await page.screenshot({ path: 'scratch/ui-cache-todas.png', fullPage: true });
  await browser.close();
})();

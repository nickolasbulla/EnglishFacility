const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  await page.waitForFunction(() => document.getElementById('turmaSelect').options.length > 1, { timeout: 30000 });

  await page.selectOption('#turmaSelect', 'TODAS');
  const start = Date.now();
  await page.click('#buscarBtn');
  await page.waitForSelector('.turma-header', { timeout: 9 * 60 * 1000 });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Concluído'), { timeout: 9 * 60 * 1000 });
  const elapsedSec = Math.round((Date.now() - start) / 1000);

  const headerCount = await page.$$eval('.turma-header', (els) => els.length);
  console.log('Tempo total (s):', elapsedSec);
  console.log('Quantidade de turmas renderizadas:', headerCount);

  await page.screenshot({ path: 'scratch/ui-todas-turmas.png', fullPage: true });

  await browser.close();
})();

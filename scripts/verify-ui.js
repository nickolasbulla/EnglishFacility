const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  await page.waitForFunction(() => document.getElementById('turmaSelect').options.length > 1, { timeout: 30000 });
  const optionCount = await page.$$eval('#turmaSelect option', (opts) => opts.length);
  console.log('Opcoes no select:', optionCount);

  await page.selectOption('#turmaSelect', '311547');
  await page.click('#buscarBtn');
  await page.waitForSelector('table', { timeout: 15000 });

  const tableText = await page.$eval('table', (t) => t.textContent.trim().replace(/\s+/g, ' '));
  console.log('Conteudo da tabela:', tableText);

  await page.screenshot({ path: 'scratch/ui-turma-unica.png', fullPage: true });

  await browser.close();
})();

const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

  await page.waitForFunction(() => document.getElementById('turmaSelect').options.length > 1, { timeout: 10000 });
  await page.selectOption('#turmaSelect', '324846');
  await page.click('#buscarBtn');
  await page.waitForSelector('table', { timeout: 10000 });
  const headerText = await page.$eval('table thead', (t) => t.textContent.trim());
  console.log('Cabecalho da tabela:', headerText);
  const bodyText = await page.$eval('table tbody', (t) => t.textContent.trim().replace(/\s+/g, ' | '));
  console.log('Conteudo:', bodyText);

  await page.screenshot({ path: 'scratch/ui-final-turma.png', fullPage: true });
  await browser.close();
})();

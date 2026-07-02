const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/tarefas.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#listaTurmas tbody tr', { timeout: 10000 });
  await page.click('a.ver-grade[data-codigo="454316"]');
  await page.waitForSelector('#gradeWrapper table', { timeout: 10000 });
  await page.screenshot({ path: 'scratch/full-range-grade.png', fullPage: true });
  await browser.close();
})();

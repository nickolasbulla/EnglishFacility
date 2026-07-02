const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/tarefas.html', { waitUntil: 'networkidle' });

  await page.waitForSelector('#listaTurmas tbody tr', { timeout: 10000 });
  const rowCount = await page.$$eval('#listaTurmas tbody tr', (rows) => rows.length);
  console.log('Linhas na lista de turmas:', rowCount);

  // marca a turma 454316 (ja sincronizada anteriormente) e visualiza a grade
  await page.click('a.ver-grade[data-codigo="454316"]');
  await page.waitForSelector('#gradeWrapper table', { timeout: 10000 });
  const headerText = await page.$eval('#gradeWrapper thead', (t) => t.textContent.trim().replace(/\s+/g, ' | '));
  console.log('Cabecalho da grade:', headerText);
  const firstRowText = await page.$eval('#gradeWrapper tbody tr', (t) => t.textContent.trim().replace(/\s+/g, ' | '));
  console.log('Primeira linha:', firstRowText);

  await page.screenshot({ path: 'scratch/tarefas-ui-grade.png', fullPage: true });
  await browser.close();
})();

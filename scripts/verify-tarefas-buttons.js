const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://localhost:3000/tarefas.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#listaTurmas tbody tr', { timeout: 10000 });

  await page.locator('.turma-check').first().check();
  const [download1] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.click('#baixarSelecionadasBtn'),
  ]);
  console.log('Baixar selecionadas -> filename:', download1.suggestedFilename());

  await page.goto('http://localhost:3000/tarefas.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#listaTurmas tbody tr', { timeout: 10000 });
  const [download2] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.click('#baixarTodasBtn'),
  ]);
  console.log('Baixar todas -> filename:', download2.suggestedFilename());

  await browser.close();
})();

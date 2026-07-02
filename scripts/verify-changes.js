const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.getElementById('turmaSelect').options.length > 1, { timeout: 10000 });
  const opts = await page.$$eval('#turmaSelect option', (o) => o.map((x) => x.textContent));
  console.log('Turmas dropdown (amostra):', opts.slice(1, 4));

  await page.goto('http://localhost:3000/tarefas.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#listaTurmas tbody tr', { timeout: 10000 });
  const linhas = await page.$$eval('#listaTurmas tbody tr td.nome a', (els) => els.map((e) => e.textContent));
  console.log('Tarefas lista (amostra):', linhas.slice(0, 4));

  // turma 764854 tinha licoes:0 antes do ajuste
  await page.click('a.ver-grade[data-codigo="764854"]');
  await page.waitForSelector('#gradeWrapper table', { timeout: 10000 });
  const headerText = await page.$eval('#gradeWrapper thead', (t) => t.textContent.trim());
  const aviso = await page.$eval('#gradeWrapper', (el) => el.textContent.includes('Nenhuma lição registrada ainda'));
  console.log('Cabecalho grade 764854 (deve ter alunos mesmo sem licao):', headerText);
  console.log('Aviso de nenhuma licao presente:', aviso);

  await page.screenshot({ path: 'scratch/verify-changes.png', fullPage: true });
  await browser.close();
})();

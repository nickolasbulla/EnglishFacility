require('dotenv').config();
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(process.env.ATHUS_URL, { waitUntil: 'networkidle' });
  await page.fill('#j_username', process.env.ATHUS_USER);
  await page.fill('#j_password', process.env.ATHUS_PASS);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }).catch(() => {}),
    page.click('#btnLogin'),
  ]);
  await page.waitForTimeout(1000);

  await page.goto(process.env.ATHUS_URL.replace(/\/$/, '') + '/cadastro/turma', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  const filterInfo = await page.evaluate(() => {
    const table = document.getElementById('tabelaConsultaTurma');
    const filterInputs = Array.from(table.querySelectorAll('thead input'));
    return filterInputs.map((i) => ({ id: i.id, name: i.name, placeholder: i.placeholder }));
  });
  console.log('Filtros:', JSON.stringify(filterInfo, null, 2));

  // tenta digitar codigo conhecido (311547) no primeiro filtro (Codigo) e ver o resultado
  const codigoFilter = page.locator('#tabelaConsultaTurma thead input').first();
  await codigoFilter.fill('311547');
  await codigoFilter.press('Enter');
  await page.waitForTimeout(1500);

  const rowsAfterFilter = await page.$$eval('#tabelaConsultaTurma tbody tr', (trs) =>
    trs.map((tr) => tr.textContent.trim().replace(/\s+/g, ' | '))
  );
  console.log('Linhas apos filtro:', JSON.stringify(rowsAfterFilter, null, 2));

  // clica na linha e no botao selecionar
  await page.locator('#tabelaConsultaTurma tbody tr').first().click();
  await page.waitForTimeout(300);
  await page.click('#botaoSelecionar');
  await page.waitForTimeout(1500);

  const alunos = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table'));
    const t = tables.find((tb) => tb.querySelector('thead')?.textContent?.includes('Status'));
    if (!t) return null;
    return Array.from(t.querySelectorAll('tbody tr')).map((tr) => tr.textContent.trim().replace(/\s+/g, ' | '));
  });
  console.log('Alunos da turma 311547:', JSON.stringify(alunos, null, 2));

  await page.screenshot({ path: 'scratch/turma-selected.png', fullPage: true });

  await browser.close();
})();

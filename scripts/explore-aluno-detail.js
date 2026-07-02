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

  // 1) inspeciona a tabela "Alunos para a Turma" apos selecionar uma turma com alunos
  await page.goto(process.env.ATHUS_URL.replace(/\/$/, '') + '/cadastro/turma', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  const filterInput = page.locator('#tabelaConsultaTurma thead input').first();
  await filterInput.fill('324846');
  await filterInput.press('Enter');
  await page.waitForTimeout(800);
  await page.locator('#tabelaConsultaTurma tbody tr').first().click();
  await page.waitForTimeout(300);
  await page.click('#botaoSelecionar');
  await page.waitForTimeout(1000);

  const alunoTableHtml = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table'));
    const t = tables.find((tb) => tb.querySelector('thead')?.textContent?.trim() === 'AlunoStatus');
    return t ? t.outerHTML : null;
  });
  console.log('--- Tabela Alunos para Turma (HTML) ---');
  console.log(alunoTableHtml);

  await browser.close();
})();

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

  const relatorios = page.locator('.ui-menuitem-text', { hasText: 'Relatórios' }).first();
  await relatorios.hover();
  await page.waitForTimeout(500);
  const relatoriosLi = relatorios.locator('xpath=ancestor::li[contains(@class,"ui-menuitem")][1]');
  const submenu = relatoriosLi.locator('.ui-menu-list').first();
  const pedagogico = submenu.locator('.ui-menuitem-text', { hasText: 'Pedagógico' }).first();
  await pedagogico.hover();
  await page.waitForTimeout(500);
  const leaf = page.locator('.ui-menuitem-text', { hasText: 'Atividades homework' }).first();
  await leaf.click();
  await page.waitForTimeout(1000);

  const turmasParaTestar = [
    ['454316 - Light - Florida', 'Beginners Two'],
    ['764854 - Hi - Virtual', 'Intermediate Four'],
  ];

  for (const [turmaLabel, livro] of turmasParaTestar) {
    console.log('Selecionando', turmaLabel, livro);
    await page.selectOption('#consultarAtividadesHomework\\:opcao', { label: turmaLabel });
    await page.selectOption('#consultarAtividadesHomework\\:livro', { label: livro });
    await page.waitForTimeout(400);

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      page.click('button:has-text("Gerar Relatório")'),
    ]);
    await page.waitForTimeout(1000);
    console.log('  download:', download ? await download.path() : 'NENHUM');

    const dialogVisible = await page.locator('.ui-dialog').filter({ hasText: 'Atividades homework' }).first().isVisible().catch(() => false);
    console.log('  dialog ainda visivel apos gerar:', dialogVisible);
  }

  await browser.close();
})();

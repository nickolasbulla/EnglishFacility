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

  await page.selectOption('#consultarAtividadesHomework\\:opcao', { label: '454316 - Light - Florida' });
  await page.selectOption('#consultarAtividadesHomework\\:livro', { label: 'Beginners Two' });
  await page.waitForTimeout(500);

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
    page.click('button:has-text("Gerar Relatório")'),
  ]);
  await page.waitForTimeout(1500);

  if (download) {
    await download.saveAs('scratch/tarefas-454316-scoped.pdf');
    console.log('PDF salvo.');
  } else {
    console.log('Sem download.');
  }

  await browser.close();
})();

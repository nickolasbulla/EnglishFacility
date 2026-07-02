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

  await page.selectOption('#consultarAtividadesHomework\\:opcao', { label: '764854 - Hi - Virtual' });
  await page.selectOption('#consultarAtividadesHomework\\:livro', { label: 'Intermediate Four' });
  await page.waitForTimeout(400);

  page.on('dialog', async (d) => { console.log('JS DIALOG:', d.message()); await d.accept(); });

  await page.click('button:has-text("Gerar Relatório")');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'scratch/homework-nodata.png', fullPage: true });
  console.log('screenshot salvo');

  await browser.close();
})();

require('dotenv').config();
const { chromium } = require('playwright');

async function withLoggedInPage(callback) {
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

  try {
    return await callback(page, context);
  } finally {
    await browser.close();
  }
}

// menuPath: ex. ['Relatórios', 'Pedagógico'] -> hover em cascata ate abrir o submenu
// leafText: texto exato do item final a clicar (abre dialog ou navega)
async function openMenuItem(page, menuPath, leafText) {
  let scope = page;
  for (const label of menuPath) {
    const item = scope.locator('.ui-menuitem-text', { hasText: label }).first();
    await item.hover();
    await page.waitForTimeout(400);
    const li = item.locator('xpath=ancestor::li[contains(@class,"ui-menuitem")][1]');
    scope = li.locator('.ui-menu-list').first();
  }

  const leaf = scope.locator('.ui-menuitem-text', { hasText: leafText }).first();
  await leaf.waitFor({ state: 'visible', timeout: 5000 });
  await leaf.click();
  await page.waitForTimeout(500);
}

// preenche campos do dialog de filtro (por label -> valor) e clica no botao (default "Ok"), retorna o PDF baixado
async function submitReportDialog(page, { fields = {}, buttonText = 'Ok' } = {}) {
  for (const [label, value] of Object.entries(fields)) {
    const input = page.locator('label', { hasText: label })
      .locator('xpath=following::input[1]');
    await input.fill(value);
  }

  const button = page.locator('button:has-text("' + buttonText + '"), .ui-button:has-text("' + buttonText + '")').first();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    button.click(),
  ]);

  return download;
}

module.exports = { withLoggedInPage, openMenuItem, submitReportDialog };

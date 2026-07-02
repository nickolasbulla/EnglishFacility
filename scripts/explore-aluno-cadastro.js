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

  await page.goto(process.env.ATHUS_URL.replace(/\/$/, '') + '/cadastro/aluno', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/cadastro-aluno.png', fullPage: true });

  const info = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table'));
    return tables.map((t, i) => ({
      i,
      id: t.closest('[id]')?.id,
      headerText: t.querySelector('thead')?.textContent?.trim()?.slice(0, 150) || null,
    }));
  });
  console.log('Tabelas:', JSON.stringify(info, null, 2));

  await browser.close();
})();

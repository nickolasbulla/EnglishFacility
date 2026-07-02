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
  console.log('URL:', page.url());
  await page.screenshot({ path: 'scratch/turma-list.png', fullPage: true });

  const rows = await page.$$eval('table tr', (trs) =>
    trs.slice(0, 10).map((tr) => tr.textContent.trim().replace(/\s+/g, ' | '))
  );
  console.log('Linhas de tabela encontradas:', JSON.stringify(rows, null, 2));

  require('fs').writeFileSync('scratch/turma-list.html', await page.content());

  await browser.close();
})();

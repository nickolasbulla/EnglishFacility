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

  const info = await page.evaluate(() => {
    const table = document.getElementById('tabelaConsultaTurma');
    const wrapper = table.closest('.ui-datatable');
    const next = wrapper.querySelector('.ui-paginator-next');
    const totalRowsText = wrapper.querySelector('.ui-paginator-current')?.textContent || null;
    return {
      nextClass: next ? next.className : null,
      nextOuter: next ? next.outerHTML.slice(0, 300) : null,
      totalRowsText,
    };
  });
  console.log(JSON.stringify(info, null, 2));

  await browser.close();
})();

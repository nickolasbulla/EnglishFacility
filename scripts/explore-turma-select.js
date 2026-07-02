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
    const tables = Array.from(document.querySelectorAll('table'));
    const consulta = tables[8];
    const wrapper = consulta.closest('[id]');
    const firstRow = consulta.querySelector('tbody tr');
    return {
      wrapperId: wrapper ? wrapper.id : null,
      wrapperClasses: wrapper ? wrapper.className : null,
      firstRowOuter: firstRow ? firstRow.outerHTML.slice(0, 500) : null,
      firstRowClasses: firstRow ? firstRow.className : null,
      firstRowOnclick: firstRow ? firstRow.getAttribute('onclick') : null,
    };
  });
  console.log(JSON.stringify(info, null, 2));

  const selecionarBtn = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button, a, span'));
    const b = btns.find((el) => el.textContent.trim() === 'Selecionar');
    return b ? b.outerHTML.slice(0, 400) : null;
  });
  console.log('Botao Selecionar:', selecionarBtn);

  await browser.close();
})();

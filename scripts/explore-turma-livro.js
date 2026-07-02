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

  for (const codigo of ['324846', '454316', '764854']) {
    const filterInput = page.locator('#tabelaConsultaTurma thead input').first();
    await filterInput.fill(codigo);
    await filterInput.press('Enter');
    await page.waitForTimeout(800);
    await page.locator('#tabelaConsultaTurma tbody tr').first().click();
    await page.waitForTimeout(300);
    await page.click('#botaoSelecionar');
    await page.waitForTimeout(1000);

    const livroValue = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('td, label, span'));
      const label = all.find((l) => l.textContent.trim().replace(/\s*\*$/, '') === 'Livro');
      if (!label) return 'LABEL_NAO_ENCONTRADO';
      let input = label.parentElement.querySelector('input');
      if (!input && label.nextElementSibling) input = label.nextElementSibling.querySelector('input') || label.nextElementSibling;
      return input ? (input.value ?? input.textContent) : 'INPUT_NAO_ENCONTRADO: ' + label.outerHTML.slice(0, 200);
    });
    console.log(`Turma ${codigo} -> Livro: "${livroValue}"`);
  }

  await browser.close();
})();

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

  const filterInfo = await page.evaluate(() => {
    const table = document.getElementById('tabelaConsultaAluno');
    return Array.from(table.querySelectorAll('thead input')).map((i) => i.id);
  });
  console.log('Filtros:', JSON.stringify(filterInfo, null, 2));

  await page.click('button:has-text("Procurar")').catch((e) => console.log('procurar falhou', e.message));
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/aluno-apos-procurar.png', fullPage: true });

  const nomeFilter = page.locator('#tabelaConsultaAluno thead input').first();

  for (const termo of ['Maria', 'Nickolas', 'Nickolas Costa Bulla']) {
    await nomeFilter.click();
    await nomeFilter.fill('');
    await nomeFilter.pressSequentially(termo, { delay: 80 });
    await nomeFilter.press('Enter');
    await page.waitForTimeout(1500);
    const rows = await page.$$eval('#tabelaConsultaAluno tbody tr', (trs) =>
      trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()))
    );
    console.log(`Termo "${termo}" ->`, JSON.stringify(rows));
  }


  await browser.close();
})();

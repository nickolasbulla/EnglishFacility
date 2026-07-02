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

  await page.screenshot({ path: 'scratch/step0-before.png', fullPage: true });

  const relatorios = page.locator('.ui-menuitem-text', { hasText: 'Relatórios' }).first();
  await relatorios.hover();
  await page.waitForTimeout(600);

  // escopa a busca de "Pedagogico" dentro do submenu ja aberto (irmao do item Relatorios)
  const relatoriosLi = relatorios.locator('xpath=ancestor::li[contains(@class,"ui-menuitem")][1]');
  const submenu = relatoriosLi.locator('.ui-menu-list').first();
  const pedagogico = submenu.locator('.ui-menuitem-text', { hasText: 'Pedagógico' }).first();
  await pedagogico.hover();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'scratch/step2-hover-pedagogico.png', fullPage: true });

  const leaf = page.locator('.ui-menuitem-text', { hasText: 'Alunos Matriculados' }).first();
  await leaf.waitFor({ state: 'visible', timeout: 5000 });
  console.log('Leaf href/onclick:', await leaf.evaluate((el) => el.closest('a')?.outerHTML.slice(0, 500)));
  await leaf.click();
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(1500);
  console.log('URL apos clique:', page.url());
  await page.screenshot({ path: 'scratch/step3-report.png', fullPage: true });

  const okBtn = page.locator('button:has-text("Ok"), .ui-button:has-text("Ok")').first();
  console.log('Ok outerHTML:', await okBtn.evaluate((el) => el.outerHTML));

  page.on('download', (d) => console.log('DOWNLOAD:', d.url(), d.suggestedFilename()));
  page.on('response', (r) => {
    const ct = r.headers()['content-type'] || '';
    if (ct.includes('pdf') || ct.includes('octet-stream') || r.url().toLowerCase().includes('report') || r.url().toLowerCase().includes('relatorio')) {
      console.log('RESPONSE:', r.status(), ct, r.url());
    }
  });

  const [popup, download] = await Promise.all([
    context.waitForEvent('page', { timeout: 6000 }).catch(() => null),
    page.waitForEvent('download', { timeout: 6000 }).catch(() => null),
    okBtn.click(),
  ]);
  await page.waitForTimeout(3000);

  if (popup) {
    console.log('Nova aba aberta:', popup.url());
    await popup.waitForLoadState('networkidle').catch(() => {});
    console.log('Nova aba URL final:', popup.url());
    await popup.screenshot({ path: 'scratch/step4-popup.png', fullPage: true }).catch((e) => console.log('screenshot popup falhou', e.message));
  } else if (download) {
    console.log('Download disparado:', download.url(), download.suggestedFilename());
    await download.saveAs('scratch/downloaded-report.pdf');
  } else {
    console.log('Nenhuma aba/download novos. URL atual:', page.url());
    await page.screenshot({ path: 'scratch/step4-same-page.png', fullPage: true });
  }

  const html = await page.content();
  require('fs').writeFileSync('scratch/report-page.html', html);
  console.log('HTML salvo em scratch/report-page.html');

  await browser.close();
})();

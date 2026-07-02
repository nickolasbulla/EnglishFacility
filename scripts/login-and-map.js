require('dotenv').config();
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    recordHar: { path: 'scratch/session.har', mode: 'full' },
  });
  const page = await context.newPage();

  const apiCalls = [];
  page.on('response', async (res) => {
    const ct = res.headers()['content-type'] || '';
    if (ct.includes('json')) {
      apiCalls.push({ url: res.url(), status: res.status(), method: res.request().method() });
    }
  });

  await page.goto(process.env.ATHUS_URL, { waitUntil: 'networkidle' });
  await page.fill('#j_username', process.env.ATHUS_USER);
  await page.fill('#j_password', process.env.ATHUS_PASS);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }).catch(() => {}),
    page.click('#btnLogin'),
  ]);

  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'scratch/after-login.png', fullPage: true });
  console.log('URL pos-login:', page.url());
  console.log('Titulo:', await page.title());

  const links = await page.$$eval('a, [role="menuitem"], .nav-link, .menu-item', (els) =>
    els
      .map((el) => ({
        text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
        href: el.getAttribute('href'),
      }))
      .filter((l) => l.text || l.href)
  );
  console.log('Links de navegacao encontrados:', JSON.stringify(links, null, 2));

  console.log('Chamadas JSON detectadas ate agora:', JSON.stringify(apiCalls, null, 2));

  await context.close();
  await browser.close();
})();

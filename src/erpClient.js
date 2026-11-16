require('dotenv').config();
const { chromium } = require('playwright');
const { ErroApp, etapa } = require('./erros');

const VARIAVEIS_ENV = ['ATHUS_URL', 'ATHUS_USER', 'ATHUS_PASS'];

async function withLoggedInPage(callback) {
  const faltando = VARIAVEIS_ENV.filter((v) => !process.env[v]);
  if (faltando.length) throw new ErroApp('EF-001', faltando.join(', '));

  const browser = await etapa('EF-002', null, () => chromium.launch({ headless: true }));
  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    await etapa('EF-101', process.env.ATHUS_URL, () => page.goto(process.env.ATHUS_URL, { waitUntil: 'networkidle' }));
    await etapa('EF-103', null, async () => {
      await page.fill('#j_username', process.env.ATHUS_USER);
      await page.fill('#j_password', process.env.ATHUS_PASS);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle' }).catch(() => {}),
        page.click('#btnLogin'),
      ]);
    });
    // se o campo de senha continua na tela, o Athus recusou o login
    if (await page.locator('#j_password').isVisible().catch(() => false)) {
      throw new ErroApp('EF-102');
    }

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

// --- esperas baseadas na resposta real do Athus (em vez de pausas fixas) ---

const TIMEOUT_ATHUS = 30000;

// espera a fila de ajax do PrimeFaces esvaziar (respostas ja aplicadas na tela)
async function esperarAjaxOcioso(page) {
  await page.waitForFunction(
    () => !window.PrimeFaces || !PrimeFaces.ajax || PrimeFaces.ajax.Queue.isEmpty(),
    null, { timeout: TIMEOUT_ATHUS },
  );
}

// executa `acao` e espera terminar a requisicao ajax disparada pelo componente `source`
// (ex.: 'tabelaConsultaTurma' para o filtro/paginacao da tabela de turmas)
async function comAjax(page, source, acao) {
  const resposta = page.waitForResponse((r) => {
    const req = r.request();
    if (req.method() !== 'POST' || req.headers()['faces-request'] !== 'partial/ajax') return false;
    const m = (req.postData() || '').match(/javax\.faces\.source=([^&]*)/);
    return !!m && decodeURIComponent(m[1]) === source;
  }, { timeout: TIMEOUT_ATHUS });
  await acao();
  await resposta;
  await esperarAjaxOcioso(page);
}

// executa `acao` que submete o formulario e recarrega a pagina, e espera a nova pagina carregar
async function comRecarga(page, acao) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: TIMEOUT_ATHUS }),
    acao(),
  ]);
}

// abre uma pagina do Athus pelo caminho (ex.: '/cadastro/turma') e espera carregar
async function abrirPagina(page, caminho) {
  const base = process.env.ATHUS_URL.replace(/\/$/, '');
  await page.goto(base + caminho, { waitUntil: 'domcontentloaded' });
  await esperarAjaxOcioso(page);
}

module.exports = {
  withLoggedInPage, openMenuItem, submitReportDialog,
  esperarAjaxOcioso, comAjax, comRecarga, abrirPagina,
};

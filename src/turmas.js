const TURMA_URL_PATH = '/cadastro/turma';
const STATUS_PERMITIDOS = ['Ativo', 'Aguardando início das aulas'];

async function gotoTurmaPage(page) {
  const base = process.env.ATHUS_URL.replace(/\/$/, '');
  await page.goto(base + TURMA_URL_PATH, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
}

function extractRows(page, tableSelector) {
  return page.$$eval(`${tableSelector} tbody tr`, (trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()))
  );
}

async function isNextPageDisabled(page) {
  return page.evaluate(() => {
    const btn = document.querySelector('#tabelaConsultaTurma').closest('.ui-datatable')
      .querySelector('.ui-paginator-next');
    return !btn || btn.classList.contains('ui-state-disabled');
  });
}

// lista todas as turmas cadastradas, percorrendo a paginacao da tela de Cadastro de Turma
async function listTurmas(page) {
  await gotoTurmaPage(page);

  const turmas = [];
  while (true) {
    const rows = await extractRows(page, '#tabelaConsultaTurma');
    for (const cols of rows) {
      const [codigo, curso, sala, vagas, vagasDisp, professor, ativo] = cols;
      turmas.push({ codigo, curso, sala, vagas, vagasDisp, professor, ativo });
    }

    if (await isNextPageDisabled(page)) break;
    await page.locator('.ui-paginator-next').first().click();
    await page.waitForTimeout(600);
  }

  return turmas.filter((t) => t.ativo === 'Ativo');
}

// assume que a pagina de turma ja esta aberta (gotoTurmaPage ja chamado antes)
// filtra pelo codigo, seleciona a linha e le a tabela "Alunos para a Turma"
async function getAlunosDaTurma(page, codigo) {
  const filterInput = page.locator('#tabelaConsultaTurma thead input').first();
  await filterInput.fill(String(codigo));
  await filterInput.press('Enter');
  await page.waitForTimeout(800);

  const row = page.locator('#tabelaConsultaTurma tbody tr').first();
  await row.click();
  await page.waitForTimeout(300);
  await page.click('#botaoSelecionar');
  await page.waitForTimeout(1000);

  const rows = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table'));
    const t = tables.find((tb) => tb.querySelector('thead')?.textContent?.trim() === 'AlunoStatus');
    if (!t) return [];
    return Array.from(t.querySelectorAll('tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim())
    );
  });

  return rows
    .map(([aluno, status]) => ({ aluno, status }))
    .filter((a) => STATUS_PERMITIDOS.includes(a.status));
}

module.exports = { gotoTurmaPage, listTurmas, getAlunosDaTurma };

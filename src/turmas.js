const { comAjax, comRecarga, abrirPagina } = require('./erpClient');
const { ErroApp } = require('./erros');

const TURMA_URL_PATH = '/cadastro/turma';
const STATUS_PERMITIDOS = ['Ativo', 'Aguardando início das aulas'];

async function gotoTurmaPage(page) {
  await abrirPagina(page, TURMA_URL_PATH);
}

function extractRows(page, tableSelector) {
  return page.$$eval(`${tableSelector} tbody tr`, (trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()))
  );
}

function linhaParaTurma(cols) {
  const [codigo, curso, sala, vagas, vagasDisp, professor, ativo] = cols;
  return { codigo, curso, sala, vagas, vagasDisp, professor, ativo };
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
    for (const cols of rows) turmas.push(linhaParaTurma(cols));

    if (await isNextPageDisabled(page)) break;
    await comAjax(page, 'tabelaConsultaTurma', () => page.locator('.ui-paginator-next').first().click());
  }

  return turmas.filter((t) => t.ativo === 'Ativo');
}

// assume que a pagina de turma ja esta aberta. Filtra a tabela pelo codigo, seleciona a linha
// com exatamente esse codigo e abre o cadastro da turma (recarrega a pagina; a tabela de
// consulta continua disponivel para a proxima turma). Retorna os dados atuais da turma
// (curso, sala, professor...) lidos da linha. Lanca EF-309 se a turma nao existe mais no Athus.
async function abrirCadastroDaTurma(page, codigo) {
  const filterInput = page.locator('#tabelaConsultaTurma thead input').first();
  await comAjax(page, 'tabelaConsultaTurma', async () => {
    await filterInput.fill(String(codigo));
    await filterInput.press('Enter');
  });

  const rows = await extractRows(page, '#tabelaConsultaTurma');
  const indice = rows.findIndex((cols) => cols[0] === String(codigo));
  if (indice < 0) throw new ErroApp('EF-309', `turma ${codigo}`);

  await page.locator('#tabelaConsultaTurma tbody tr').nth(indice).click(); // selecao e' so no navegador
  await comRecarga(page, () => page.click('#botaoSelecionar'));
  return linhaParaTurma(rows[indice]);
}

// le a tabela "Alunos para a Turma" do cadastro de turma aberto (so alunos ativos/aguardando)
async function lerAlunosDaPagina(page) {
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

// le o campo "Livro" do cadastro de turma aberto
async function lerLivroDaPagina(page) {
  return page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('td, label, span'));
    const label = all.find((l) => l.textContent.trim().replace(/\s*\*$/, '') === 'Livro');
    if (!label) return null;
    const input = label.parentElement.querySelector('input');
    return input ? input.value.trim() : null;
  });
}

// campo "Professor" do cadastro de turma aberto: um <select> comum (o id é gerado pelo JSF e muda
// entre versões do Athus, por isso é achado pelo rótulo). Retorna { id, atual, opcoes } ou null.
// atual/opcoes são os values do Athus (ex.: "Sem professor " tem espaço no fim)
async function lerProfessorDaPagina(page) {
  return page.evaluate(() => {
    const td = Array.from(document.querySelectorAll('td'))
      .find((c) => c.textContent.trim().replace(/\s*\*$/, '') === 'Professor' && c.nextElementSibling?.querySelector('select'));
    if (!td) return null;
    const sel = td.nextElementSibling.querySelector('select');
    return {
      id: sel.id,
      atual: sel.value,
      opcoes: Array.from(sel.options).map((o) => o.value).filter((v) => v !== ''),
    };
  });
}

// assume que a pagina de turma ja esta aberta (gotoTurmaPage ja chamado antes)
async function getAlunosDaTurma(page, codigo) {
  await abrirCadastroDaTurma(page, codigo);
  return lerAlunosDaPagina(page);
}

module.exports = {
  gotoTurmaPage, abrirCadastroDaTurma, lerAlunosDaPagina, lerLivroDaPagina, lerProfessorDaPagina, listTurmas, getAlunosDaTurma,
};

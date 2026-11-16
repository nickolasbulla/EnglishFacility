const { comAjax, abrirPagina } = require('./erpClient');

const ALUNO_URL_PATH = '/cadastro/aluno';

// abre a tela de cadastro de alunos e ativa o modo de busca (necessario clicar
// em "Procurar" uma vez antes do filtro da tabela de consulta funcionar)
async function gotoAlunoPage(page) {
  await abrirPagina(page, ALUNO_URL_PATH);
  const procurar = page.locator('button:has-text("Procurar")');
  const source = await procurar.getAttribute('id');
  await comAjax(page, source, () => procurar.click());
}

// assume que gotoAlunoPage ja foi chamado antes. busca pelo nome exato do aluno
// e retorna a data de nascimento (string dd/mm/aaaa) ou null se nao encontrar
async function getDataNascimento(page, nomeAluno) {
  const filterInput = page.locator('#tabelaConsultaAluno thead input').first();
  await comAjax(page, 'tabelaConsultaAluno', async () => {
    await filterInput.fill(nomeAluno);
    await filterInput.press('Enter');
  });

  const rows = await page.$$eval('#tabelaConsultaAluno tbody tr', (trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()))
  );

  if (!rows.length || rows[0].length < 3) return null;

  const alvo = nomeAluno.trim().toLowerCase();
  const linha = rows.find((r) => r[0].trim().toLowerCase() === alvo) || rows[0];
  return linha[2] || null;
}

module.exports = { gotoAlunoPage, getDataNascimento };

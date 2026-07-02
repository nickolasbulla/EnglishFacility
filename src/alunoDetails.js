const ALUNO_URL_PATH = '/cadastro/aluno';

// abre a tela de cadastro de alunos e ativa o modo de busca (necessario clicar
// em "Procurar" uma vez antes do filtro da tabela de consulta funcionar)
async function gotoAlunoPage(page) {
  const base = process.env.ATHUS_URL.replace(/\/$/, '');
  await page.goto(base + ALUNO_URL_PATH, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.click('button:has-text("Procurar")');
  await page.waitForTimeout(500);
}

// assume que gotoAlunoPage ja foi chamado antes. busca pelo nome exato do aluno
// e retorna a data de nascimento (string dd/mm/aaaa) ou null se nao encontrar
async function getDataNascimento(page, nomeAluno) {
  const filterInput = page.locator('#tabelaConsultaAluno thead input').first();
  await filterInput.click();
  await filterInput.fill('');
  await filterInput.pressSequentially(nomeAluno, { delay: 20 });
  await filterInput.press('Enter');
  await page.waitForTimeout(900);

  const rows = await page.$$eval('#tabelaConsultaAluno tbody tr', (trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim()))
  );

  if (!rows.length || rows[0].length < 3) return null;

  const alvo = nomeAluno.trim().toLowerCase();
  const linha = rows.find((r) => r[0].trim().toLowerCase() === alvo) || rows[0];
  return linha[2] || null;
}

module.exports = { gotoAlunoPage, getDataNascimento };

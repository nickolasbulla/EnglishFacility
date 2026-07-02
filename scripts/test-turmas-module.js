const { withLoggedInPage } = require('../src/erpClient');
const { gotoTurmaPage, listTurmas, getAlunosDaTurma } = require('../src/turmas');

(async () => {
  await withLoggedInPage(async (page) => {
    const turmas = await listTurmas(page);
    console.log('Total de turmas:', turmas.length);
    console.log('Primeiras 3:', JSON.stringify(turmas.slice(0, 3), null, 2));

    await gotoTurmaPage(page);
    for (const t of turmas.slice(0, 2)) {
      const alunos = await getAlunosDaTurma(page, t.codigo);
      console.log(`Turma ${t.codigo} (${t.curso}) - ${alunos.length} alunos:`, JSON.stringify(alunos));
    }
  });
})();

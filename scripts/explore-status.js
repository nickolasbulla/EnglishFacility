const { withLoggedInPage } = require('../src/erpClient');
const { gotoTurmaPage, listTurmas, getAlunosDaTurma } = require('../src/turmas');

(async () => {
  await withLoggedInPage(async (page) => {
    const turmas = await listTurmas(page);
    const ativas = turmas.filter((t) => t.ativo === 'Ativo');
    console.log('Turmas ativas:', ativas.length, 'de', turmas.length);

    await gotoTurmaPage(page);
    const statusSet = new Set();
    for (const t of ativas.slice(0, 8)) {
      const alunos = await getAlunosDaTurma(page, t.codigo);
      alunos.forEach((a) => statusSet.add(a.status));
      console.log(t.codigo, t.curso, '->', JSON.stringify(alunos));
    }
    console.log('Status distintos encontrados:', [...statusSet]);
  });
})();

const { withLoggedInPage } = require('./erpClient');
const { gotoTurmaPage, listTurmas, getAlunosDaTurma } = require('./turmas');
const { gotoAlunoPage, getDataNascimento } = require('./alunoDetails');
const { replaceTurmasData } = require('./db');

async function syncTurmas() {
  const turmasComAlunos = await withLoggedInPage(async (page) => {
    const turmas = await listTurmas(page);

    await gotoTurmaPage(page);
    const turmasBrutas = [];
    for (const turma of turmas) {
      const alunos = await getAlunosDaTurma(page, turma.codigo);
      turmasBrutas.push({ ...turma, alunos });
    }

    // busca a data de nascimento de cada aluno unico (cache por nome evita repetir a mesma busca)
    const dataNascimentoPorNome = new Map();
    await gotoAlunoPage(page);
    for (const turma of turmasBrutas) {
      for (const { aluno } of turma.alunos) {
        if (!dataNascimentoPorNome.has(aluno)) {
          const dataNascimento = await getDataNascimento(page, aluno);
          dataNascimentoPorNome.set(aluno, dataNascimento);
        }
      }
    }

    return turmasBrutas.map((t) => ({
      ...t,
      alunos: t.alunos.map(({ aluno }) => ({
        aluno,
        dataNascimento: dataNascimentoPorNome.get(aluno) || null,
      })),
    }));
  });

  replaceTurmasData(turmasComAlunos);
  return { turmas: turmasComAlunos.length };
}

module.exports = { syncTurmas };

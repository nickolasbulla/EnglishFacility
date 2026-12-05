const { withLoggedInPage } = require('./erpClient');
const { gotoTurmaPage, listTurmas, abrirCadastroDaTurma, lerAlunosDaPagina, lerLivroDaPagina, lerProfessorDaPagina } = require('./turmas');
const { gotoAlunoPage, getDataNascimento } = require('./alunoDetails');
const { replaceTurmasData, getDatasNascimentoConhecidas, salvarProfessores } = require('./db');
const { etapa } = require('./erros');

// onProgress({ etapa, concluidas, total, atual }) e' chamado ao longo da sincronizacao;
// total 0 = etapa sem contagem (a tela mostra barra animada)
async function syncTurmas(onProgress = () => {}) {
  const turmasComAlunos = await withLoggedInPage(async (page) => {
    onProgress({ etapa: 'Lendo lista de turmas', concluidas: 0, total: 0, atual: null });
    const turmas = await etapa('EF-202', null, () => listTurmas(page));

    await etapa('EF-202', null, () => gotoTurmaPage(page));
    const turmasBrutas = [];
    for (const [i, turma] of turmas.entries()) {
      onProgress({ etapa: 'Etapa 1/2 · alunos das turmas', concluidas: i, total: turmas.length, atual: `turma ${turma.codigo}` });
      // no cadastro da turma: dados atuais da linha, alunos ativos e livro (mesma tela, sem custo extra)
      const lida = await etapa('EF-203', `turma ${turma.codigo}`, async () => {
        const dados = await abrirCadastroDaTurma(page, turma.codigo);
        if (i === 0) { // lista de professores do Athus (para "Mudar professor"); é a mesma em toda turma
          const campo = await lerProfessorDaPagina(page).catch(() => null);
          if (campo) salvarProfessores(campo.opcoes.map((p) => p.trim()));
        }
        return { ...dados, alunos: await lerAlunosDaPagina(page), livro: await lerLivroDaPagina(page) };
      });
      turmasBrutas.push(lida);
    }

    // data de nascimento nao muda: reaproveita as ja salvas e so busca no Athus
    // os alunos novos ou que ficaram sem data no sync anterior
    const dataNascimentoPorNome = getDatasNascimentoConhecidas();
    const nomesUnicos = [...new Set(turmasBrutas.flatMap((t) => t.alunos.map(({ aluno }) => aluno)))];
    const aBuscar = nomesUnicos.filter((nome) => !dataNascimentoPorNome.has(nome));
    if (aBuscar.length) {
      await etapa('EF-204', null, () => gotoAlunoPage(page));
      for (const [i, aluno] of aBuscar.entries()) {
        onProgress({ etapa: 'Etapa 2/2 · datas de nascimento (alunos novos)', concluidas: i, total: aBuscar.length, atual: aluno });
        dataNascimentoPorNome.set(aluno, await etapa('EF-205', `aluno ${aluno}`, () => getDataNascimento(page, aluno)));
      }
    }
    console.log(`Sync turmas: ${nomesUnicos.length} alunos, ${aBuscar.length} buscados no Athus, ${nomesUnicos.length - aBuscar.length} reaproveitados.`);

    return turmasBrutas.map((t) => ({
      ...t,
      alunos: t.alunos.map(({ aluno }) => ({
        aluno,
        dataNascimento: dataNascimentoPorNome.get(aluno) || null,
      })),
    }));
  });

  onProgress({ etapa: 'Salvando', concluidas: 0, total: 0, atual: null });
  await etapa('EF-206', null, () => replaceTurmasData(turmasComAlunos));
  return { turmas: turmasComAlunos.length };
}

module.exports = { syncTurmas };

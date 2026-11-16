const { withLoggedInPage } = require('./erpClient');
const { gotoTurmaPage, abrirCadastroDaTurma, lerAlunosDaPagina, lerLivroDaPagina } = require('./turmas');
const { gotoAlunoPage, getDataNascimento } = require('./alunoDetails');
const {
  LIVROS_SUPORTADOS, gerarRelatorioHomework, voltarParaInicio, parseGradeLicoes, extractText,
} = require('./tarefas');
const {
  getTurmaByCodigo, replaceTurmaLicoes, atualizarTurmaEAlunos, getDatasNascimentoConhecidas,
} = require('./db');
const { ErroApp, etapa, logErro } = require('./erros');

// Sincroniza as tarefas das turmas pedidas. Tudo e' lido do Athus NA HORA (nada vem de cache,
// exceto datas de nascimento ja conhecidas, que nao mudam):
//   Etapa 1/3 - para cada turma: abre o cadastro e le livro + dados da turma + alunos ativos
//   Etapa 2/3 - busca a data de nascimento dos alunos que ainda nao estao no banco (alunos novos)
//               e salva a turma com a lista de alunos atual (entram novos, saem desistentes/transferidos)
//   Etapa 3/3 - abre o relatorio "Atividades homework" uma vez e gera o de cada turma em sequencia
// Erro em uma turma nao interrompe as demais; a turma com erro mantem os dados antigos.
//
// onProgress({ etapa, concluidas, total, atual }) e' chamado ao longo da sincronizacao
async function syncTarefasParaTurmas(codigos, onProgress = () => {}) {
  return withLoggedInPage(async (page) => {
    const resultados = new Map(); // codigo -> resultado (mantem a ordem pedida no final)
    const falhar = (codigo, err) => {
      if (!(err instanceof ErroApp)) err = new ErroApp('EF-900', `turma ${codigo}`, err);
      logErro(err);
      resultados.set(codigo, { codigo, codigoErro: err.codigo, erro: err.message });
    };

    // ---------- Etapa 1/3: livro, dados e alunos de cada turma ----------
    const lidas = []; // { codigo, turma, livro, alunos }
    await etapa('EF-303', null, () => gotoTurmaPage(page));
    let recarregarTelaTurma = false;
    for (const [i, codigo] of codigos.entries()) {
      onProgress({ etapa: 'Etapa 1/3 · livro e alunos das turmas', concluidas: i, total: codigos.length, atual: `turma ${codigo}` });
      try {
        if (!getTurmaByCodigo(codigo)) throw new ErroApp('EF-302', `turma ${codigo}`);
        if (recarregarTelaTurma) {
          await etapa('EF-303', `turma ${codigo}`, () => gotoTurmaPage(page));
          recarregarTelaTurma = false;
        }
        const lida = await etapa('EF-303', `turma ${codigo}`, async () => {
          const turma = await abrirCadastroDaTurma(page, codigo);
          return { codigo, turma, livro: await lerLivroDaPagina(page), alunos: await lerAlunosDaPagina(page) };
        });
        lidas.push(lida);
      } catch (err) {
        falhar(codigo, err);
        recarregarTelaTurma = true; // a tela pode ter ficado em estado inesperado
      }
    }

    // ---------- Etapa 2/3: datas de nascimento dos alunos novos + salvar turmas ----------
    const datas = getDatasNascimentoConhecidas();
    const novos = [...new Set(lidas.flatMap((l) => l.alunos.map((a) => a.aluno)))].filter((n) => !datas.has(n));
    if (novos.length) {
      await etapa('EF-204', null, () => gotoAlunoPage(page));
      for (const [i, aluno] of novos.entries()) {
        onProgress({ etapa: 'Etapa 2/3 · datas de nascimento (alunos novos)', concluidas: i, total: novos.length, atual: aluno });
        try {
          datas.set(aluno, await etapa('EF-205', `aluno ${aluno}`, () => getDataNascimento(page, aluno)));
        } catch (err) {
          // sem a data, o aluno entra sem data de nascimento; a proxima sincronizacao tenta de novo
          logErro(err);
        }
      }
    }

    const paraRelatorio = []; // { codigo, livro }
    for (const l of lidas) {
      try {
        const alunos = l.alunos.map(({ aluno }) => ({ aluno, dataNascimento: datas.get(aluno) || null }));
        await etapa('EF-308', `turma ${l.codigo}`, () => atualizarTurmaEAlunos({ ...l.turma, livro: l.livro }, alunos));
        if (!l.livro || !LIVROS_SUPORTADOS.includes(l.livro)) {
          await etapa('EF-308', `turma ${l.codigo}`, () => replaceTurmaLicoes(l.codigo, l.livro, false, []));
          resultados.set(l.codigo, { codigo: l.codigo, livro: l.livro, suportado: false, alunos: alunos.length });
        } else {
          paraRelatorio.push({ codigo: l.codigo, livro: l.livro, alunos: alunos.length });
        }
      } catch (err) {
        falhar(l.codigo, err);
      }
    }

    // ---------- Etapa 3/3: relatorios de homework (dialog aberto uma vez) ----------
    for (const [i, { codigo, livro, alunos }] of paraRelatorio.entries()) {
      onProgress({ etapa: 'Etapa 3/3 · relatórios de homework', concluidas: i, total: paraRelatorio.length, atual: `turma ${codigo}` });
      try {
        const pdfBuffer = await etapa('EF-304', `turma ${codigo}`, () => gerarRelatorioHomework(page, codigo, livro));
        const registros = pdfBuffer
          ? await etapa('EF-307', `turma ${codigo}`, async () => parseGradeLicoes(await extractText(pdfBuffer)))
          : [];
        await etapa('EF-308', `turma ${codigo}`, () => replaceTurmaLicoes(codigo, livro, true, registros));
        resultados.set(codigo, { codigo, livro, suportado: true, alunos, licoes: registros.length });
      } catch (err) {
        falhar(codigo, err);
        await voltarParaInicio(page).catch(() => {}); // recupera a tela para a proxima turma
      }
    }

    onProgress({ etapa: 'Concluído', concluidas: codigos.length, total: codigos.length, atual: null });
    return codigos.map((c) => resultados.get(c));
  });
}

module.exports = { syncTarefasParaTurmas };

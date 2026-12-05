// Página "Turmas": alunos ativos de cada turma, com data de nascimento.
// Toda a estrutura/comportamento vem de pagina.js (padrão único das páginas).

criarPaginaDeTurmas({
  id: 'turmas',
  titulo: 'Relatório de Turmas',
  vazio: 'Nenhuma turma salva. Clique em "Atualizar todas" para buscar do Athus.',

  async carregar() {
    const [turmas, s] = await Promise.all([
      fetchApi('/api/turmas-com-alunos', undefined, 'EF-502'),
      fetchApi('/api/sync/status', undefined, 'EF-502'),
    ]);
    return { turmas, lastSync: s.lastSync, syncInProgress: s.syncInProgress };
  },

  colunas: [
    { titulo: 'Professor', html: (t) => escapeHtml(t.professor) },
    { titulo: 'Alunos', classe: 'col-num num', html: (t) => (t.alunos.length ? t.alunos.length : '<span class="suave">0</span>') },
  ],

  kpis(turmas) {
    const alunos = turmas.flatMap((t) => t.alunos);
    const vazias = turmas.filter((t) => !t.alunos.length).length;
    const kids = turmas.filter((t) => /^kids$/i.test(String(t.curso || '').trim())).length;
    return [
      { rotulo: 'Turmas ativas', valor: turmas.length, detalhe: `${turmas.length - kids} regulares · ${kids} Kids` },
      { rotulo: 'Alunos ativos', valor: alunos.length, detalhe: turmas.length ? `média de ${(alunos.length / turmas.length).toFixed(1).replace('.', ',')} por turma` : '' },
      { rotulo: 'Turmas sem alunos', valor: vazias, tom: vazias ? 'alerta' : '', detalhe: 'nenhum aluno ativo' },
    ];
  },

  sync: {
    statusUrl: '/api/sync/status',
    botoes: [{ id: 'atualizarTodas', rotulo: 'Atualizar todas' }],
    iniciar: () => ({ url: '/api/sync' }),
    resumo: (d) => ({ tipo: 'sucesso', texto: 'Sincronização concluída', detalhe: `${d.turmas} turmas atualizadas do Athus.` }),
  },

  ver: {
    subtitulo: 'Alunos ativos e data de nascimento',
    carregar: (codigos) => fetchApi(codigosNaUrl('/api/turmas-com-alunos', codigos), undefined, 'EF-503'),
    bloco: (t) => ({
      meta: [], // professor e nº de alunos já estão na própria linha
      conteudo: tabelaNumeradaHtml(
        [{ titulo: 'Aluno' }, { titulo: 'Data de nascimento', classe: 'col-data' }],
        t.alunos.map((a) => [a.aluno, a.dataNascimento || '-']),
        'Nenhum aluno ativo nesta turma.',
      ),
    }),
  },

  mudarLivro: true,
  mudarProfessor: true,
  baixar: { formato: 'PDF', url: (codigos) => codigosNaUrl('/api/turmas-com-alunos/pdf', codigos) },
});

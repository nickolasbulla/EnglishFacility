// Página "Chamada": planilha de chamada (XLSX) de cada turma, a partir dos modelos da escola.
// Toda a estrutura/comportamento vem de pagina.js (padrão único das páginas).
// Usa os mesmos dados da página Turmas (a sincronização é a mesma).

// regras iguais às de src/chamada.js
const ehKids = (t) => /^kids$/i.test(String(t.curso || '').trim());
const linhasDoModelo = (t) => (ehKids(t) ? 12 : 13);

function primeiroNomeProfessor(professor) {
  const nome = String(professor || '').trim();
  if (!nome || /^sem professor$/i.test(nome)) return '';
  return nome.split(/\s+/)[0];
}

function alunosEmOrdem(alunos) {
  return alunos.map((a) => a.aluno).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

criarPaginaDeTurmas({
  id: 'chamada',
  titulo: 'Relatório de Chamada',
  descricao: 'Planilha de chamada (XLSX) de cada turma: professor, turma, livro e alunos em ordem alfabética. Turmas Kids usam a ficha Kids. A4 paisagem, uma folha por aba.',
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
    { titulo: 'Livro', html: (t) => (t.livro ? escapeHtml(t.livro) : '<span class="selo selo-aviso">sem livro</span>') },
    { titulo: 'Ficha', html: (t) => (ehKids(t) ? 'Kids' : 'Regular') },
    { titulo: 'Alunos', classe: 'col-num num', html: (t) => (t.alunos.length ? t.alunos.length : '<span class="suave">0</span>') },
  ],

  kpis(turmas) {
    const semLivro = turmas.filter((t) => !t.livro).length;
    const prontas = turmas.length - turmas.filter((t) => !t.livro || t.alunos.length > linhasDoModelo(t)).length;
    const kids = turmas.filter(ehKids).length;
    return [
      { rotulo: 'Turmas', valor: turmas.length, detalhe: `${turmas.length - kids} regulares · ${kids} Kids` },
      { rotulo: 'Prontas para gerar', valor: prontas, tom: 'sucesso', detalhe: 'com livro e alunos dentro das linhas do modelo' },
      { rotulo: 'Sem livro', valor: semLivro, tom: semLivro ? 'alerta' : '', detalhe: 'atualize as turmas' },
    ];
  },

  avisos(turmas) {
    const avisos = [];
    const semLivro = turmas.filter((t) => !t.livro).length;
    const acima = turmas.filter((t) => t.alunos.length > linhasDoModelo(t)).map((t) => `${t.codigo} (${t.alunos.length}/${linhasDoModelo(t)})`);
    if (semLivro) avisos.push(`${plural(semLivro, 'turma sem livro carregado', 'turmas sem livro carregado')} — clique em "Atualizar todas" para ler o livro do Athus.`);
    if (acima.length) avisos.push(`Mais alunos do que linhas no modelo de chamada: ${acima.join(', ')}. A geração dessas turmas vai falhar (EF-405).`);
    return avisos;
  },

  sync: {
    statusUrl: '/api/sync/status',
    botoes: [{ id: 'atualizarTodas', rotulo: 'Atualizar todas' }],
    iniciar: () => ({ url: '/api/sync' }),
    resumo: (d) => ({ tipo: 'sucesso', texto: 'Sincronização concluída', detalhe: `${d.turmas} turmas atualizadas do Athus.` }),
  },

  ver: {
    subtitulo: 'Prévia do que vai na planilha',
    carregar: (codigos) => fetchApi(codigosNaUrl('/api/turmas-com-alunos', codigos), undefined, 'EF-503'),
    bloco: (t) => ({
      meta: [
        ['Teacher', primeiroNomeProfessor(t.professor) || '–'],
        ['Group', t.codigo],
        ['Book', t.livro || '–'],
        ['Ficha', ehKids(t) ? 'Kids' : 'Regular'],
      ],
      conteudo: tabelaNumeradaHtml([{ titulo: 'Aluno (ordem da planilha)' }], alunosEmOrdem(t.alunos).map((n) => [n]), 'Nenhum aluno ativo nesta turma.'),
    }),
  },

  baixar: { formato: 'XLSX', url: (codigos) => codigosNaUrl('/api/chamada/xlsx', codigos) },
});

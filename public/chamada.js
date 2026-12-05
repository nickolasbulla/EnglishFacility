// Página "Chamada": planilha de chamada (XLSX) de cada turma, a partir dos modelos da escola.
// Toda a estrutura/comportamento vem de pagina.js (padrão único das páginas).
// Usa os mesmos dados da página Turmas (a sincronização é a mesma).

// regras iguais às de src/chamada.js
const ehKids = (t) => /^kids$/i.test(String(t.curso || '').trim());
const linhasDoModelo = (t) => (ehKids(t) ? 12 : 13);

// caixa "Nome no arquivo" de um aluno no detalhe da turma (marcada = é quem dá nome ao arquivo)
function caixaAlunoArquivo(t, aluno) {
  return `<input type="checkbox" data-aluno-arquivo="${escapeHtml(aluno)}" data-turma="${escapeHtml(t.codigo)}"
    ${aluno === t.alunoArquivo ? 'checked' : ''} aria-label="Usar ${escapeHtml(aluno)} no nome do arquivo" title="Usar no nome do arquivo">`;
}

criarPaginaDeTurmas({
  id: 'chamada',
  titulo: 'Relatório de Chamada',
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
    { titulo: 'Alunos', classe: 'col-num num', html: (t) => (t.alunos.length ? t.alunos.length : '<span class="suave">0</span>') },
  ],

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
      // professor e livro já estão nas barras de troca, e turma/ficha na própria linha
      meta: [],
      conteudo: tabelaNumeradaHtml(
        [{ titulo: 'Aluno (ordem da planilha)' }, { titulo: 'Nome no arquivo', classe: 'col-nome-arquivo', html: true }],
        t.alunos.map((a) => [a.aluno, caixaAlunoArquivo(t, a.aluno)]),
        'Nenhum aluno ativo nesta turma.',
      ),
    }),
    // marcar um aluno: ele passa a dar nome ao arquivo ("324846 - Fulano.xlsx"). Sempre há um
    // marcado (o padrão é o primeiro em ordem alfabética), então desmarcar não faz nada
    async aoMudar(e, { recarregar, notificar }) {
      const caixa = e.target.closest('input[data-aluno-arquivo]');
      if (!caixa) return;
      if (!caixa.checked) { caixa.checked = true; return; }
      caixa.closest('table').querySelectorAll('input[data-aluno-arquivo]').forEach((c) => { c.checked = c === caixa; });
      try {
        await fetchApi(`/api/turmas/${encodeURIComponent(caixa.dataset.turma)}/aluno-arquivo`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aluno: caixa.dataset.alunoArquivo }),
        }, 'EF-509');
      } catch (err) {
        notificar.erro(err, 'EF-509');
        console.error(err);
      }
      await recarregar(); // atualiza o nome do arquivo mostrado (e desfaz a marcação se falhou)
    },
  },

  mudarLivro: true,
  mudarProfessor: true,
  baixar: { formato: 'XLSX', url: (codigos) => codigosNaUrl('/api/chamada/xlsx', codigos) },
});

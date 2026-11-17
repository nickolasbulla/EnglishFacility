// Página "Tarefas": percentual de acerto de cada aluno em cada lição de homework.
// Toda a estrutura/comportamento vem de pagina.js (padrão único das páginas).

function corPercentual(p) {
  if (p >= 90) return 'pct-alto';
  if (p >= 70) return 'pct-medio';
  return 'pct-baixo';
}

function gradeHtml({ licoes, alunos, grid }) {
  if (!alunos.length) return '<p class="aviso">Nenhum aluno ativo nesta turma.</p>';
  if (!licoes.length) return '<p class="aviso">Nenhuma lição registrada ainda para esta turma.</p>';
  const cabecalho = alunos.map((a) => `<th>${escapeHtml(a)}</th>`).join('');
  const linhas = licoes.map((licao) => {
    const cols = alunos.map((a) => {
      const pct = grid[licao]?.[a];
      return pct === undefined ? '<td class="vazio">–</td>' : `<td class="${corPercentual(pct)}">${pct}%</td>`;
    }).join('');
    return `<tr><td class="licao">Lição ${escapeHtml(licao)}</td>${cols}</tr>`;
  }).join('');
  return `
    <div class="tabela-envelope">
      <table class="tabela grade">
        <thead><tr><th>Lição</th>${cabecalho}</tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    </div>`;
}

function livroHtml(t) {
  if (t.suportado === false) return `<span class="suave">${escapeHtml(t.livro || 'sem livro')}</span> <span class="selo selo-aviso">sem suporte</span>`;
  return t.livro ? escapeHtml(t.livro) : '<span class="suave">–</span>';
}

function atualizacaoHtml(iso) {
  if (!iso) return '<span class="selo selo-aviso">nunca</span>';
  return `<span class="ponto ${frescor(iso)}"></span> <span title="${escapeHtml(formatarData(iso))}">${escapeHtml(tempoRelativo(iso))}</span>`;
}

criarPaginaDeTurmas({
  id: 'tarefas',
  titulo: 'Relatório de Tarefas',
  descricao: 'Percentual de acerto de cada aluno em cada lição de homework. Turmas Kids não participam.',
  vazio: 'Nenhuma turma salva. Atualize as turmas na página Turmas.',
  codigoErroCarregar: 'EF-504',

  async carregar() {
    const [turmas, s] = await Promise.all([
      fetchApi('/api/tarefas/turmas', undefined, 'EF-504'),
      fetchApi('/api/tarefas/sync/status', undefined, 'EF-504'),
    ]);
    return { turmas, lastSync: dataMaisRecente(turmas.map((t) => t.lastSync)), syncInProgress: s.syncInProgress };
  },

  colunas: [
    { titulo: 'Professor', html: (t) => escapeHtml(t.professor) },
    { titulo: 'Livro', html: livroHtml },
    { titulo: 'Última atualização', classe: 'col-data', html: (t) => atualizacaoHtml(t.lastSync) },
  ],
  linhaClasse: (t) => (t.suportado === false ? 'inativa' : ''),

  kpis(turmas) {
    const suportadas = turmas.filter((t) => t.suportado === true).length;
    const semSuporte = turmas.filter((t) => t.suportado === false).length;
    const desatualizadas = turmas.filter((t) => frescor(t.lastSync) === 'velho').length;
    return [
      { rotulo: 'Turmas', valor: turmas.length, detalhe: 'exceto Kids' },
      { rotulo: 'Com homework', valor: suportadas, tom: 'sucesso', detalhe: 'livro com relatório no Athus' },
      { rotulo: 'Sem suporte', valor: semSuporte, detalhe: 'livro sem relatório de homework' },
      { rotulo: 'Desatualizadas', valor: desatualizadas, tom: desatualizadas ? 'alerta' : '', detalhe: 'há mais de 7 dias ou nunca' },
    ];
  },

  sync: {
    statusUrl: '/api/tarefas/sync/status',
    botoes: [
      { id: 'atualizarSelecionadas', rotulo: 'Atualizar selecionadas', selecionadas: true },
      { id: 'atualizarTodas', rotulo: 'Atualizar todas' },
    ],
    iniciar: (codigos) => ({
      url: '/api/tarefas/sync',
      opcoes: { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigos }) },
    }),
    resumo(d) {
      const comErro = d.resultado.filter((r) => r.erro);
      const ok = d.resultado.length - comErro.length;
      if (!comErro.length) return { tipo: 'sucesso', texto: 'Sincronização concluída', detalhe: `${plural(ok, 'turma atualizada', 'turmas atualizadas')}.` };
      return {
        tipo: 'aviso',
        texto: `Sincronização concluída com ${plural(comErro.length, 'falha', 'falhas')}`,
        detalhe: `${ok} ok. Falharam: ${comErro.map((r) => `${r.codigo} (${r.codigoErro})`).join(', ')} — detalhes no console do servidor.`,
      };
    },
  },

  ver: {
    subtitulo: 'Percentual de acerto por lição',
    codigoErro: 'EF-505',
    topo: `<div class="legenda"><span><i class="pct-alto"></i>90% ou mais</span><span><i class="pct-medio"></i>70% a 89%</span><span><i class="pct-baixo"></i>abaixo de 70%</span><span>– sem registro</span></div>`,
    async carregar(codigos) {
      const alvo = codigos || (await fetchApi('/api/tarefas/turmas', undefined, 'EF-505')).map((t) => String(t.codigo));
      return Promise.all(alvo.map((c) => fetchApi(`/api/tarefas/${encodeURIComponent(c)}/grid`, undefined, 'EF-505')));
    },
    bloco: (g) => ({
      meta: [['Livro', g.livro || '–'], ['Atualizado', g.lastSync ? tempoRelativo(g.lastSync) : 'nunca']],
      conteudo: gradeHtml(g),
    }),
  },

  baixar: { formato: 'PDF', url: (codigos) => codigosNaUrl('/api/tarefas/pdf', codigos) },
});

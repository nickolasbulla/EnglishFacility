// Página "Relatório de Tarefas". Mesma estrutura de app.js:
// carregarLista > mostrarTurmas > baixarPdf > sincronizar > inicialização

const listaBody = document.querySelector('#listaTurmas tbody');
const atualizarSelecionadasBtn = document.getElementById('atualizarSelecionadasBtn');
const atualizarTodasBtn = document.getElementById('atualizarTodasBtn');
const verSelecionadasBtn = document.getElementById('verSelecionadasBtn');
const verTodasBtn = document.getElementById('verTodasBtn');
const baixarSelecionadasBtn = document.getElementById('baixarSelecionadasBtn');
const baixarTodasBtn = document.getElementById('baixarTodasBtn');
const ultimaAtualizacaoEl = document.getElementById('ultimaAtualizacao');
const resultadoEl = document.getElementById('resultado');

const status = criarStatus(document.getElementById('status'));
const selecao = criarSelecaoTurmas(document.getElementById('marcarTodas'), status);
const barraProgresso = criarBarraProgresso(document.getElementById('progresso'));
const botoesSync = [atualizarSelecionadasBtn, atualizarTodasBtn];
const STATUS_URL = '/api/tarefas/sync/status';

let turmasDaLista = [];

// ---------- lista de turmas ----------

function livroHtml(t) {
  if (t.suportado === false) return `${escapeHtml(t.livro || 'sem livro')} (sem suporte)`;
  return escapeHtml(t.livro || '-');
}

async function carregarLista() {
  const [turmas, sync] = await Promise.all([
    fetchApi('/api/tarefas/turmas', undefined, 'EF-504'),
    fetchApi(STATUS_URL, undefined, 'EF-504'),
  ]);
  turmasDaLista = turmas;
  ultimaAtualizacaoEl.textContent = `Última atualização: ${formatarData(dataMaisRecente(turmas.map((t) => t.lastSync)))}`;
  selecao.resetar();

  if (!turmas.length) {
    listaBody.innerHTML = '<tr><td colspan="5" class="vazia">Nenhuma turma salva. Atualize as turmas na página Turmas.</td></tr>';
    return sync.syncInProgress;
  }

  listaBody.innerHTML = turmas.map((t) => `
    <tr class="${t.suportado === false ? 'inativa' : ''}">
      <td class="col-check"><input type="checkbox" class="turma-check" value="${escapeHtml(t.codigo)}" /></td>
      <td><a href="#" class="ver-turma" data-codigo="${escapeHtml(t.codigo)}">${escapeHtml(rotuloTurma(t))}</a></td>
      <td>${escapeHtml(t.professor)}</td>
      <td>${livroHtml(t)}</td>
      <td class="col-data">${formatarData(t.lastSync)}</td>
    </tr>
  `).join('');

  listaBody.querySelectorAll('.ver-turma').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      mostrarTurmas([el.dataset.codigo]);
    });
  });
  return sync.syncInProgress;
}

// ---------- ver (resultado) ----------

function corPercentual(p) {
  if (p >= 90) return 'pct-alto';
  if (p >= 70) return 'pct-medio';
  return 'pct-baixo';
}

function tabelaGradeHtml({ licoes, alunos, grid }) {
  if (!alunos.length) return '<p class="aviso">Nenhum aluno ativo nesta turma.</p>';
  if (!licoes.length) return '<p class="aviso">Nenhuma lição registrada ainda para esta turma.</p>';
  const cabecalho = alunos.map((a) => `<th>${escapeHtml(a)}</th>`).join('');
  const linhas = licoes.map((licao) => {
    const cols = alunos.map((a) => {
      const pct = grid[licao]?.[a];
      return pct === undefined ? '<td>-</td>' : `<td class="${corPercentual(pct)}">${pct}%</td>`;
    }).join('');
    return `<tr><td class="licao">Lição ${escapeHtml(licao)}</td>${cols}</tr>`;
  }).join('');
  return `
    <div class="rolagem-horizontal">
      <table class="tabela grade">
        <thead><tr><th>Lição</th>${cabecalho}</tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    </div>`;
}

// codigos: lista de códigos, ou null para todas as turmas da lista
async function mostrarTurmas(codigos) {
  const alvo = codigos || turmasDaLista.map((t) => t.codigo);
  status.info('Carregando tarefas...');
  try {
    const grades = await Promise.all(alvo.map((c) => fetchApi(`/api/tarefas/${encodeURIComponent(c)}/grid`, undefined, 'EF-505')));
    resultadoEl.innerHTML = grades.map((g) => blocoTurmaHtml(
      g,
      `Livro: ${escapeHtml(g.livro || '-')} · Atualizado em: ${formatarData(g.lastSync)}`,
      tabelaGradeHtml(g),
    )).join('');
    status.limpar();
    resultadoEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    status.erro(err, 'EF-505');
    console.error(err);
  }
}

// ---------- PDF ----------

function baixarPdf(codigos) {
  window.location.href = codigos
    ? `/api/tarefas/pdf?codigos=${encodeURIComponent(codigos.join(','))}`
    : '/api/tarefas/pdf';
}

// ---------- sincronização ----------

async function acompanharSyncEmAndamento() {
  botoesSync.forEach((b) => (b.disabled = true));
  status.info('Já existe uma sincronização em andamento — acompanhando...');
  try {
    await barraProgresso.aguardarEmAndamento(STATUS_URL);
    status.info('Sincronização concluída.');
    await carregarLista();
  } finally {
    botoesSync.forEach((b) => (b.disabled = false));
  }
}

// codigos: lista de códigos, ou null para todas
async function sincronizar(codigos) {
  botoesSync.forEach((b) => (b.disabled = true));
  status.limpar();
  const pararProgresso = barraProgresso.acompanhar(STATUS_URL);
  let emAndamento = false;
  try {
    const data = await iniciarSync('/api/tarefas/sync', {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigos }),
    });
    if (data.emAndamento) {
      emAndamento = true;
    } else {
      const comErro = data.resultado.filter((r) => r.erro);
      const resumo = `Sincronização concluída (${data.resultado.length - comErro.length} turma(s)).`;
      if (comErro.length) {
        status.aviso(`${resumo} Falharam: ${comErro.map((r) => `${r.codigo} (${r.codigoErro})`).join(', ')} — detalhes no console do servidor.`);
        console.warn('Turmas com erro na sincronização:', comErro);
      } else {
        status.info(resumo);
      }
      await carregarLista();
    }
  } catch (err) {
    status.erro(err, 'EF-900', { dicaServidor: true });
    console.error(err);
  } finally {
    pararProgresso();
    botoesSync.forEach((b) => (b.disabled = false));
  }
  if (emAndamento) await acompanharSyncEmAndamento();
}

// ---------- botões ----------

atualizarSelecionadasBtn.addEventListener('click', () => { const c = selecao.exigir(); if (c) sincronizar(c); });
atualizarTodasBtn.addEventListener('click', () => sincronizar(null));
verSelecionadasBtn.addEventListener('click', () => { const c = selecao.exigir(); if (c) mostrarTurmas(c); });
verTodasBtn.addEventListener('click', () => mostrarTurmas(null));
baixarSelecionadasBtn.addEventListener('click', () => { const c = selecao.exigir(); if (c) baixarPdf(c); });
baixarTodasBtn.addEventListener('click', () => baixarPdf(null));

// ---------- inicialização ----------

(async () => {
  try {
    const emAndamento = await carregarLista();
    if (emAndamento) await acompanharSyncEmAndamento();
  } catch (err) {
    status.erro(err, 'EF-504');
    console.error(err);
  }
})();

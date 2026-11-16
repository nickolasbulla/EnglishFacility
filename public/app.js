// Página "Relatório de Turmas". Mesma estrutura de tarefas.js:
// carregarLista > mostrarTurmas > baixarPdf > sincronizar > inicialização

const listaBody = document.querySelector('#listaTurmas tbody');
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
const botoesSync = [atualizarTodasBtn];
const STATUS_URL = '/api/sync/status';

// ---------- lista de turmas ----------

async function carregarLista() {
  const [turmas, sync] = await Promise.all([
    fetchApi('/api/turmas-com-alunos', undefined, 'EF-502'),
    fetchApi(STATUS_URL, undefined, 'EF-502'),
  ]);
  ultimaAtualizacaoEl.textContent = `Última atualização: ${formatarData(sync.lastSync)}`;
  selecao.resetar();

  if (!turmas.length) {
    listaBody.innerHTML = '<tr><td colspan="5" class="vazia">Nenhuma turma salva. Clique em "Atualizar todas".</td></tr>';
    return sync.syncInProgress;
  }

  listaBody.innerHTML = turmas.map((t) => `
    <tr>
      <td class="col-check"><input type="checkbox" class="turma-check" value="${escapeHtml(t.codigo)}" /></td>
      <td><a href="#" class="ver-turma" data-codigo="${escapeHtml(t.codigo)}">${escapeHtml(rotuloTurma(t))}</a></td>
      <td>${escapeHtml(t.professor)}</td>
      <td>${escapeHtml(t.sala)}</td>
      <td class="col-num">${t.alunos.length}</td>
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

function tabelaAlunosHtml(alunos) {
  if (!alunos.length) return '<p class="aviso">Nenhum aluno ativo nesta turma.</p>';
  const linhas = alunos.map((a) => `
    <tr><td>${escapeHtml(a.aluno)}</td><td class="col-data">${escapeHtml(a.dataNascimento || '-')}</td></tr>`).join('');
  return `
    <table class="tabela">
      <thead><tr><th>Aluno</th><th class="col-data">Data de nascimento</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>`;
}

// codigos: lista de códigos, ou null para todas as turmas
async function mostrarTurmas(codigos) {
  const url = codigos ? `/api/turmas-com-alunos?codigos=${encodeURIComponent(codigos.join(','))}` : '/api/turmas-com-alunos';
  status.info('Carregando alunos...');
  try {
    const turmas = await fetchApi(url, undefined, 'EF-503');
    resultadoEl.innerHTML = turmas.map((t) => blocoTurmaHtml(
      t,
      `Sala: ${escapeHtml(t.sala)} · ${t.alunos.length} aluno(s)`,
      tabelaAlunosHtml(t.alunos),
    )).join('');
    status.limpar();
    resultadoEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    status.erro(err, 'EF-503');
    console.error(err);
  }
}

// ---------- PDF ----------

function baixarPdf(codigos) {
  window.location.href = codigos
    ? `/api/turmas-com-alunos/pdf?codigos=${encodeURIComponent(codigos.join(','))}`
    : '/api/turmas-com-alunos/pdf';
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

async function sincronizar() {
  botoesSync.forEach((b) => (b.disabled = true));
  status.limpar();
  const pararProgresso = barraProgresso.acompanhar(STATUS_URL);
  let emAndamento = false;
  try {
    const data = await iniciarSync('/api/sync');
    if (data.emAndamento) {
      emAndamento = true;
    } else {
      status.info(`Sincronização concluída (${data.turmas} turmas).`);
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

atualizarTodasBtn.addEventListener('click', () => sincronizar());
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
    status.erro(err, 'EF-502');
    console.error(err);
  }
})();

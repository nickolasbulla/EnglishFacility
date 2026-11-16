// Página "Relatório de Chamada". Mesma estrutura de app.js e tarefas.js:
// carregarLista > mostrarTurmas > baixarXlsx > sincronizar > inicialização
// Usa os mesmos dados da página Turmas (a sincronização é a mesma: "Atualizar todas").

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
// linhas de alunos de cada modelo de chamada (ver src/chamada.js): Kids usa a ficha Kids
const linhasDoModelo = (t) => (/^kids$/i.test(String(t.curso || '').trim()) ? 12 : 13);

// ---------- regras da chamada (iguais às de src/chamada.js) ----------

function primeiroNomeProfessor(professor) {
  const nome = String(professor || '').trim();
  if (!nome || /^sem professor$/i.test(nome)) return '';
  return nome.split(/\s+/)[0];
}

function alunosEmOrdem(alunos) {
  return alunos.map((a) => a.aluno).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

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
      <td>${escapeHtml(t.livro || '-')}</td>
      <td class="col-num">${t.alunos.length}</td>
    </tr>
  `).join('');

  listaBody.querySelectorAll('.ver-turma').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      mostrarTurmas([el.dataset.codigo]);
    });
  });

  const semLivro = turmas.filter((t) => !t.livro).length;
  const acimaDoLimite = turmas.filter((t) => t.alunos.length > linhasDoModelo(t)).map((t) => `${t.codigo} (${t.alunos.length}/${linhasDoModelo(t)})`);
  const avisos = [];
  if (semLivro) avisos.push(`${semLivro} turma(s) sem livro carregado — clique em "Atualizar todas" para ler o livro do Athus.`);
  if (acimaDoLimite.length) avisos.push(`Turma(s) com mais alunos do que linhas no modelo de chamada: ${acimaDoLimite.join(', ')}.`);
  if (avisos.length) status.aviso(avisos.join(' '));
  return sync.syncInProgress;
}

// ---------- ver (resultado): prévia do que vai na planilha ----------

function tabelaChamadaHtml(nomes) {
  if (!nomes.length) return '<p class="aviso">Nenhum aluno ativo nesta turma.</p>';
  const linhas = nomes.map((n, i) => `<tr><td class="col-num">${i + 1}</td><td>${escapeHtml(n)}</td></tr>`).join('');
  return `
    <table class="tabela">
      <thead><tr><th class="col-num">Nº</th><th>Aluno (ordem da planilha)</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>`;
}

// codigos: lista de códigos, ou null para todas as turmas
async function mostrarTurmas(codigos) {
  const url = codigos ? `/api/turmas-com-alunos?codigos=${encodeURIComponent(codigos.join(','))}` : '/api/turmas-com-alunos';
  status.info('Carregando turmas...');
  try {
    const turmas = await fetchApi(url, undefined, 'EF-503');
    resultadoEl.innerHTML = turmas.map((t) => blocoTurmaHtml(
      t,
      `Teacher: ${escapeHtml(primeiroNomeProfessor(t.professor) || '-')} · Group: ${escapeHtml(t.codigo)} · Book: ${escapeHtml(t.livro || '-')}`,
      tabelaChamadaHtml(alunosEmOrdem(t.alunos)),
    )).join('');
    status.limpar();
    resultadoEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    status.erro(err, 'EF-503');
    console.error(err);
  }
}

// ---------- XLSX ----------

// uma turma -> .xlsx; várias (ou todas) -> .zip com um .xlsx por turma
function baixarXlsx(codigos) {
  window.location.href = codigos
    ? `/api/chamada/xlsx?codigos=${encodeURIComponent(codigos.join(','))}`
    : '/api/chamada/xlsx';
}

// ---------- sincronização (a mesma da página Turmas) ----------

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
baixarSelecionadasBtn.addEventListener('click', () => { const c = selecao.exigir(); if (c) baixarXlsx(c); });
baixarTodasBtn.addEventListener('click', () => baixarXlsx(null));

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

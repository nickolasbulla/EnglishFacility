const turmaSelect = document.getElementById('turmaSelect');
const buscarBtn = document.getElementById('buscarBtn');
const pdfBtn = document.getElementById('pdfBtn');
const syncBtn = document.getElementById('syncBtn');
const statusEl = document.getElementById('status');
const resultadoEl = document.getElementById('resultado');
const lastSyncEl = document.getElementById('lastSync');

function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR');
}

function simplificarCurso(curso) {
  return curso.replace(/\(\s*um ano\s*\)/i, '').trim();
}

async function atualizarLastSync() {
  const res = await fetch('/api/sync/status');
  const { lastSync, syncInProgress } = await res.json();
  lastSyncEl.textContent = `Última atualização: ${formatarData(lastSync)}`;
  syncBtn.disabled = syncInProgress;
  return syncInProgress;
}

async function carregarTurmas() {
  const res = await fetch('/api/turmas');
  const turmas = await res.json();

  turmaSelect.innerHTML = '';
  turmaSelect.appendChild(new Option('Todas as turmas', 'TODAS'));
  for (const t of turmas) {
    const label = `${t.codigo} - ${simplificarCurso(t.curso)} (${t.professor})`;
    turmaSelect.appendChild(new Option(label, t.codigo));
  }
}

function renderAlunosTable(alunos) {
  if (!alunos.length) return '<p>Nenhum aluno encontrado.</p>';
  const rows = alunos.map((a) => `<tr><td>${a.aluno}</td><td>${a.dataNascimento || '-'}</td></tr>`).join('');
  return `<table><thead><tr><th>Aluno</th><th>Data de Nascimento</th></tr></thead><tbody>${rows}</tbody></table>`;
}

async function buscarUmaTurma(codigo) {
  const res = await fetch(`/api/turmas/${codigo}/alunos`);
  const alunos = await res.json();
  resultadoEl.innerHTML = renderAlunosTable(alunos);
}

async function buscarTodasAsTurmas() {
  const res = await fetch('/api/turmas-com-alunos');
  const turmas = await res.json();
  resultadoEl.innerHTML = turmas
    .map((t) => `
      <h3 class="turma-header">${t.codigo} - ${simplificarCurso(t.curso)} (${t.professor})</h3>
      ${renderAlunosTable(t.alunos)}
    `)
    .join('');
}

buscarBtn.addEventListener('click', async () => {
  const codigo = turmaSelect.value;
  if (!codigo) return;

  resultadoEl.innerHTML = '';
  buscarBtn.disabled = true;
  try {
    statusEl.textContent = codigo === 'TODAS' ? 'Buscando todas as turmas...' : `Buscando alunos da turma ${codigo}...`;
    if (codigo === 'TODAS') {
      await buscarTodasAsTurmas();
    } else {
      await buscarUmaTurma(codigo);
    }
    statusEl.textContent = 'Concluído.';
  } catch (err) {
    statusEl.textContent = 'Erro ao buscar dados. Veja o console do servidor.';
    console.error(err);
  } finally {
    buscarBtn.disabled = false;
  }
});

pdfBtn.addEventListener('click', () => {
  const codigo = turmaSelect.value;
  if (!codigo) return;

  const url = codigo === 'TODAS' ? '/api/turmas-com-alunos/pdf' : `/api/turmas/${codigo}/pdf`;
  window.location.href = url;
});

syncBtn.addEventListener('click', async () => {
  syncBtn.disabled = true;
  statusEl.textContent = 'Sincronizando com o Athus, isso pode levar 1-2 minutos...';
  try {
    const res = await fetch('/api/sync', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Falha na sincronização');
    statusEl.textContent = `Sincronização concluída (${data.turmas} turmas).`;
    await atualizarLastSync();
    await carregarTurmas();
  } catch (err) {
    statusEl.textContent = 'Erro ao sincronizar. Veja o console do servidor.';
    console.error(err);
  } finally {
    syncBtn.disabled = false;
  }
});

(async () => {
  try {
    await atualizarLastSync();
    await carregarTurmas();
  } catch (err) {
    statusEl.textContent = 'Erro ao carregar dados iniciais.';
    console.error(err);
  }
})();

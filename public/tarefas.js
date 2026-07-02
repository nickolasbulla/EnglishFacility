const listaTurmasBody = document.querySelector('#listaTurmas tbody');
const marcarTodasCheckbox = document.getElementById('marcarTodas');
const atualizarSelecionadasBtn = document.getElementById('atualizarSelecionadasBtn');
const atualizarTodasBtn = document.getElementById('atualizarTodasBtn');
const baixarSelecionadasBtn = document.getElementById('baixarSelecionadasBtn');
const baixarTodasBtn = document.getElementById('baixarTodasBtn');
const statusEl = document.getElementById('status');
const gradeWrapper = document.getElementById('gradeWrapper');

let turmas = [];

function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR');
}

function simplificarCurso(curso) {
  return curso.replace(/\(\s*um ano\s*\)/i, '').trim();
}

async function carregarTurmas() {
  const res = await fetch('/api/tarefas/turmas');
  turmas = await res.json();

  listaTurmasBody.innerHTML = turmas.map((t) => `
    <tr class="${t.suportado === false ? 'sem-suporte' : ''}" data-codigo="${t.codigo}">
      <td><input type="checkbox" class="turma-check" value="${t.codigo}" /></td>
      <td class="nome"><a href="#" class="ver-grade" data-codigo="${t.codigo}">${t.codigo} - ${simplificarCurso(t.curso)} (${t.professor})</a></td>
      <td>${t.livro || '-'}${t.suportado === false ? ' (sem suporte)' : ''}</td>
      <td>${formatarData(t.lastSync)}</td>
    </tr>
  `).join('');

  document.querySelectorAll('.ver-grade').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      mostrarGrade(el.dataset.codigo);
    });
  });
}

function corPercentual(p) {
  if (p >= 90) return 'pct-alto';
  if (p >= 70) return 'pct-medio';
  return 'pct-baixo';
}

async function mostrarGrade(codigo) {
  statusEl.textContent = `Carregando grade da turma ${codigo}...`;
  const res = await fetch(`/api/tarefas/${codigo}/grid`);
  const { licoes, alunos, grid, livro, lastSync } = await res.json();

  const meta = `<p>Livro: ${livro || '-'} | Atualizado em: ${formatarData(lastSync)}</p>`;

  if (!alunos.length) {
    gradeWrapper.innerHTML = `<h3>Turma ${codigo}</h3>${meta}<p>Nenhum aluno ativo encontrado para esta turma.</p>`;
    statusEl.textContent = '';
    return;
  }

  const aviso = licoes.length ? '' : '<p>Nenhuma lição registrada ainda para esta turma.</p>';
  const headerCols = alunos.map((a) => `<th>${a}</th>`).join('');
  const rows = licoes.map((licao) => {
    const cols = alunos.map((a) => {
      const pct = grid[licao]?.[a];
      if (pct === undefined) return '<td>-</td>';
      return `<td class="${corPercentual(pct)}">${pct}%</td>`;
    }).join('');
    return `<tr><td class="licao-label">${licao}</td>${cols}</tr>`;
  }).join('');

  gradeWrapper.innerHTML = `
    <h3>Turma ${codigo}</h3>
    ${meta}
    ${aviso}
    <table>
      <thead><tr><th>Lição</th>${headerCols}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  statusEl.textContent = '';
}

async function sincronizar(codigos) {
  const botoes = [atualizarSelecionadasBtn, atualizarTodasBtn];
  botoes.forEach((b) => (b.disabled = true));
  statusEl.textContent = codigos
    ? `Sincronizando ${codigos.length} turma(s), isso pode levar alguns minutos...`
    : 'Sincronizando todas as turmas, isso pode levar vários minutos...';

  try {
    const res = await fetch('/api/tarefas/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigos }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Falha na sincronização');
    statusEl.textContent = `Sincronização concluída (${data.resultado.length} turma(s)).`;
    await carregarTurmas();
  } catch (err) {
    statusEl.textContent = 'Erro ao sincronizar. Veja o console do servidor.';
    console.error(err);
  } finally {
    botoes.forEach((b) => (b.disabled = false));
  }
}

marcarTodasCheckbox.addEventListener('change', () => {
  document.querySelectorAll('.turma-check').forEach((c) => (c.checked = marcarTodasCheckbox.checked));
});

atualizarSelecionadasBtn.addEventListener('click', () => {
  const codigos = Array.from(document.querySelectorAll('.turma-check:checked')).map((c) => c.value);
  if (!codigos.length) {
    statusEl.textContent = 'Selecione ao menos uma turma.';
    return;
  }
  sincronizar(codigos);
});

atualizarTodasBtn.addEventListener('click', () => sincronizar(null));

baixarSelecionadasBtn.addEventListener('click', () => {
  const codigos = Array.from(document.querySelectorAll('.turma-check:checked')).map((c) => c.value);
  if (!codigos.length) {
    statusEl.textContent = 'Selecione ao menos uma turma.';
    return;
  }
  window.location.href = `/api/tarefas/pdf?codigos=${codigos.join(',')}`;
});

baixarTodasBtn.addEventListener('click', () => {
  window.location.href = '/api/tarefas/pdf';
});

carregarTurmas().catch((err) => {
  statusEl.textContent = 'Erro ao carregar turmas.';
  console.error(err);
});

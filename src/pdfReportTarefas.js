// PDF do Relatório de Tarefas (padrão visual em pdfBase.js). Paisagem: a grade tem uma coluna por aluno.
const { escapeHtml, formatarData, blocoTurmaHtml, avisoHtml, documentoHtml, gerarPdf } = require('./pdfBase');

function corPercentual(p) {
  if (p >= 90) return 'pct-alto';
  if (p >= 70) return 'pct-medio';
  return 'pct-baixo';
}

function tabelaGradeHtml({ licoes, alunos, grid }) {
  if (!alunos.length) return avisoHtml('Nenhum aluno ativo nesta turma.');
  if (!licoes.length) return avisoHtml('Nenhuma lição registrada ainda para esta turma.');
  const cabecalho = alunos.map((a) => `<th>${escapeHtml(a)}</th>`).join('');
  const linhas = licoes.map((licao) => {
    const cols = alunos.map((a) => {
      const pct = grid[licao]?.[a];
      return pct === undefined ? '<td>-</td>' : `<td class="${corPercentual(pct)}">${pct}%</td>`;
    }).join('');
    return `<tr><td class="licao">Lição ${escapeHtml(licao)}</td>${cols}</tr>`;
  }).join('');
  return `
    <table class="grade">
      <thead><tr><th>Lição</th>${cabecalho}</tr></thead>
      <tbody>${linhas}</tbody>
    </table>`;
}

function blocoHtml(t) {
  return blocoTurmaHtml(
    t,
    `Livro: ${escapeHtml(t.livro || '-')} · Atualizado em: ${escapeHtml(formatarData(t.lastSync))}`,
    tabelaGradeHtml(t),
  );
}

async function generateTarefasPdf(turmas) {
  return gerarPdf(documentoHtml('Relatório de Tarefas', turmas.length, turmas.map(blocoHtml).join('')), { paisagem: true });
}

module.exports = { generateTarefasPdf };

const { chromium } = require('playwright');

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function corPercentual(p) {
  if (p >= 90) return 'pct-alto';
  if (p >= 70) return 'pct-medio';
  return 'pct-baixo';
}

function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR');
}

function simplificarCurso(curso) {
  return String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();
}

function renderTurmaSection(turma) {
  const { codigo, curso, professor, livro, lastSync, licoes, alunos, grid } = turma;

  const cabecalho = `
    <h2>${escapeHtml(codigo)} - ${escapeHtml(simplificarCurso(curso))} (${escapeHtml(professor)})</h2>
    <p class="meta">Livro: ${escapeHtml(livro || '-')} | Atualizado em: ${escapeHtml(formatarData(lastSync))}</p>
  `;

  if (!alunos.length) {
    return `${cabecalho}<p>Nenhum aluno ativo encontrado para esta turma.</p>`;
  }

  const aviso = licoes.length ? '' : '<p>Nenhuma lição registrada ainda para esta turma.</p>';
  const header = alunos.map((a) => `<th>${escapeHtml(a)}</th>`).join('');
  const rows = licoes.map((licao) => {
    const cols = alunos.map((a) => {
      const pct = grid[licao]?.[a];
      if (pct === undefined) return '<td>-</td>';
      return `<td class="${corPercentual(pct)}">${pct}%</td>`;
    }).join('');
    return `<tr><td class="licao-label">${escapeHtml(licao)}</td>${cols}</tr>`;
  }).join('');

  return `
    ${cabecalho}
    ${aviso}
    <table>
      <thead><tr><th>Lição</th>${header}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function baseHtml(title, bodyHtml) {
  return `<!DOCTYPE html>
  <html lang="pt-br">
  <head>
    <meta charset="UTF-8" />
    <style>
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { font-family: Arial, sans-serif; color: #222; }
      h1 { font-size: 18px; text-align: center; }
      h2 { font-size: 14px; margin-top: 24px; }
      .meta { font-size: 11px; color: #555; margin: 2px 0 6px; }
      table { border-collapse: collapse; width: 100%; margin-top: 4px; }
      th, td { border: 1px solid #999; padding: 3px 6px; font-size: 10px; text-align: center; }
      th:first-child, td.licao-label { text-align: left; }
      th { background: #eee; }
      .pct-alto { background: #d9f2d9; }
      .pct-medio { background: #fff3cd; }
      .pct-baixo { background: #f8d7da; }
      .secao { page-break-inside: avoid; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(title)}</h1>
    ${bodyHtml}
  </body>
  </html>`;
}

async function htmlToPdfBuffer(html) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' });
    return await page.pdf({
      format: 'A4',
      landscape: true,
      margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
    });
  } finally {
    await browser.close();
  }
}

async function generateTarefasPdf(turmas) {
  const body = turmas.map((t) => `<div class="secao">${renderTurmaSection(t)}</div>`).join('');
  const titulo = turmas.length === 1 ? 'Relatório de Tarefas' : 'Relatório de Tarefas (Turmas Selecionadas)';
  const html = baseHtml(titulo, body);
  return htmlToPdfBuffer(html);
}

module.exports = { generateTarefasPdf };

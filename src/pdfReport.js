const { chromium } = require('playwright');

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function simplificarCurso(curso) {
  return String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();
}

function renderTurmaSection(turma) {
  const rows = turma.alunos.length
    ? turma.alunos.map((a) => `<tr><td>${escapeHtml(a.aluno)}</td><td>${escapeHtml(a.dataNascimento)}</td></tr>`).join('')
    : '<tr><td colspan="2">Nenhum aluno encontrado.</td></tr>';

  return `
    <h2>${escapeHtml(turma.codigo)} - ${escapeHtml(simplificarCurso(turma.curso))} (${escapeHtml(turma.professor)})</h2>
    <table>
      <thead><tr><th>Aluno</th><th>Data de Nascimento</th></tr></thead>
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
      body { font-family: Arial, sans-serif; color: #222; }
      h1 { font-size: 18px; text-align: center; }
      h2 { font-size: 14px; margin-top: 24px; }
      table { border-collapse: collapse; width: 100%; margin-top: 8px; }
      th, td { border: 1px solid #999; padding: 4px 8px; font-size: 11px; text-align: left; }
      th { background: #eee; }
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
      margin: { top: '15mm', bottom: '15mm', left: '12mm', right: '12mm' },
    });
  } finally {
    await browser.close();
  }
}

async function generateTurmaPdf(turma) {
  const html = baseHtml('Relatório de Turma', `<div class="secao">${renderTurmaSection(turma)}</div>`);
  return htmlToPdfBuffer(html);
}

async function generateTodasTurmasPdf(turmas) {
  const body = turmas.map((t) => `<div class="secao">${renderTurmaSection(t)}</div>`).join('');
  const html = baseHtml('Relatório de Turmas', body);
  return htmlToPdfBuffer(html);
}

module.exports = { generateTurmaPdf, generateTodasTurmasPdf };

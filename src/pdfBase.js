// Base única de todos os PDFs (mesmo padrão visual das páginas: public/estilo.css).
// Regras do padrão:
// - Todo PDF: título "Relatório de X", linha "N turma(s) · Gerado em dd/mm/aaaa hh:mm",
//   e um bloco por turma com cabeçalho "código - curso — professor" + linha de meta + tabela.
// - Mesma fonte, tamanhos, cores e margens em todos. A única variação permitida é a
//   orientação: paisagem para tabelas largas (grade de tarefas), retrato para as demais.
const { chromium } = require('playwright');

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function simplificarCurso(curso) {
  return String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();
}

function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR');
}

// nome padrão de uma turma (igual às páginas): "324862 - Light"
function rotuloTurma(t) {
  return `${t.codigo} - ${simplificarCurso(t.curso)}`;
}

const ESTILO = `
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #1f2328; font-size: 10.5px; }
  .titulo { border-bottom: 2px solid #1f5fae; padding-bottom: 6px; margin-bottom: 14px; }
  .titulo h1 { margin: 0; font-size: 17px; color: #1f5fae; }
  .titulo .sub { margin-top: 2px; font-size: 9.5px; color: #59636e; }
  .bloco-turma { margin-bottom: 16px; page-break-inside: avoid; }
  .bloco-turma .cabecalho { padding: 5px 8px; background: #eef4fb; border: 1px solid #d0d7de; border-bottom: none; }
  .bloco-turma h2 { margin: 0; font-size: 12px; }
  .bloco-turma .meta { margin-top: 1px; font-size: 9.5px; color: #59636e; }
  .bloco-turma .aviso { margin: 0; padding: 6px 8px; border: 1px solid #d0d7de; color: #59636e; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d0d7de; padding: 4px 6px; text-align: left; vertical-align: middle; }
  th { background: #eef1f4; font-weight: bold; }
  .col-data { width: 120px; white-space: nowrap; }
  table.grade th, table.grade td { text-align: center; }
  table.grade th:first-child, table.grade td.licao { width: 70px; text-align: left; }
  table.grade td.licao { font-weight: bold; background: #f6f8fa; white-space: nowrap; }
  .pct-alto { background: #d9f2d9; }
  .pct-medio { background: #fff3cd; }
  .pct-baixo { background: #f8d7da; }
`;

// bloco padrão de uma turma: cabeçalho (nome + professor), meta e conteúdo (tabela ou aviso)
function blocoTurmaHtml(turma, meta, conteudoHtml) {
  return `
    <section class="bloco-turma">
      <div class="cabecalho">
        <h2>${escapeHtml(rotuloTurma(turma))} — ${escapeHtml(turma.professor)}</h2>
        <div class="meta">${meta}</div>
      </div>
      ${conteudoHtml}
    </section>`;
}

function avisoHtml(texto) {
  return `<p class="aviso">${escapeHtml(texto)}</p>`;
}

function documentoHtml(titulo, qtdTurmas, corpoHtml) {
  return `<!DOCTYPE html>
  <html lang="pt-br">
  <head><meta charset="UTF-8" /><style>${ESTILO}</style></head>
  <body>
    <div class="titulo">
      <h1>${escapeHtml(titulo)}</h1>
      <div class="sub">${qtdTurmas} turma(s) · Gerado em ${escapeHtml(formatarData(new Date().toISOString()))}</div>
    </div>
    ${corpoHtml}
  </body>
  </html>`;
}

// gera o PDF (A4, margens padrão). paisagem: só para tabelas largas
async function gerarPdf(html, { paisagem = false } = {}) {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle' });
    return await page.pdf({
      format: 'A4',
      landscape: paisagem,
      margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;font-family:Arial;font-size:8px;color:#59636e;text-align:center;">EnglishFacility · Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>',
    });
  } finally {
    await browser.close();
  }
}

module.exports = { escapeHtml, formatarData, rotuloTurma, blocoTurmaHtml, avisoHtml, documentoHtml, gerarPdf };

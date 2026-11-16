// PDF do Relatório de Turmas (padrão visual em pdfBase.js)
const { escapeHtml, blocoTurmaHtml, avisoHtml, documentoHtml, gerarPdf } = require('./pdfBase');

function tabelaAlunosHtml(alunos) {
  if (!alunos.length) return avisoHtml('Nenhum aluno ativo nesta turma.');
  const linhas = alunos.map((a) => `
    <tr><td>${escapeHtml(a.aluno)}</td><td class="col-data">${escapeHtml(a.dataNascimento || '-')}</td></tr>`).join('');
  return `
    <table>
      <thead><tr><th>Aluno</th><th class="col-data">Data de nascimento</th></tr></thead>
      <tbody>${linhas}</tbody>
    </table>`;
}

function blocoHtml(t) {
  return blocoTurmaHtml(t, `Sala: ${escapeHtml(t.sala)} · ${t.alunos.length} aluno(s)`, tabelaAlunosHtml(t.alunos));
}

async function generateTodasTurmasPdf(turmas) {
  return gerarPdf(documentoHtml('Relatório de Turmas', turmas.length, turmas.map(blocoHtml).join('')));
}

async function generateTurmaPdf(turma) {
  return generateTodasTurmasPdf([turma]);
}

module.exports = { generateTurmaPdf, generateTodasTurmasPdf };

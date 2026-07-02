const { withLoggedInPage } = require('./erpClient');
const { LIVROS_SUPORTADOS, getLivroDaTurma, gerarRelatorioHomework, parseGradeLicoes, extractText } = require('./tarefas');
const { getTurmaByCodigo, replaceTurmaLicoes } = require('./db');

async function syncTarefasParaTurmas(codigos) {
  return withLoggedInPage(async (page) => {
    const resultados = [];

    for (const codigo of codigos) {
      const turma = getTurmaByCodigo(codigo);
      if (!turma) {
        resultados.push({ codigo, erro: 'Turma não encontrada no cache local.' });
        continue;
      }

      const livro = await getLivroDaTurma(page, codigo);

      if (!livro || !LIVROS_SUPORTADOS.includes(livro)) {
        replaceTurmaLicoes(codigo, livro, false, []);
        resultados.push({ codigo, livro, suportado: false });
        continue;
      }

      const turmaLabel = `${turma.codigo} - ${turma.curso} - ${turma.sala}`;
      const pdfBuffer = await gerarRelatorioHomework(page, turmaLabel, livro);
      const registros = pdfBuffer ? parseGradeLicoes(await extractText(pdfBuffer)) : [];

      replaceTurmaLicoes(codigo, livro, true, registros);
      resultados.push({ codigo, livro, suportado: true, licoes: registros.length });
    }

    return resultados;
  });
}

module.exports = { syncTarefasParaTurmas };

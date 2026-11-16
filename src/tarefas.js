const { extractText } = require('./pdf');
const { comAjax, esperarAjaxOcioso, abrirPagina } = require('./erpClient');
const { ErroApp, etapa } = require('./erros');

const LIVROS_SUPORTADOS = [
  'Beginners One', 'Beginners Two', 'Beginners Three', 'Beginners Four',
  'Intermediate One', 'Intermediate Two', 'Intermediate Three', 'Intermediate Four',
  'Advanced One', 'Advanced Two',
];

const SELECT_TURMA = '[id="consultarAtividadesHomework:opcao"]';
const SELECT_LIVRO = '[id="consultarAtividadesHomework:livro"]';
const TEXTO_SEM_RESULTADOS = 'A consulta não obteve resultados';

// abre o dialog "Atividades homework" (Relatorios > Pedagogico) e espera a lista de turmas carregar
async function abrirDialogHomework(page) {
  // hover/click do Playwright ja esperam cada submenu ficar visivel e parado
  const relatorios = page.locator('.ui-menuitem-text', { hasText: 'Relatórios' }).first();
  await relatorios.hover();
  const relatoriosLi = relatorios.locator('xpath=ancestor::li[contains(@class,"ui-menuitem")][1]');
  const submenu = relatoriosLi.locator('.ui-menu-list').first();
  await submenu.locator('.ui-menuitem-text', { hasText: 'Pedagógico' }).first().hover();
  await page.locator('.ui-menuitem-text', { hasText: 'Atividades homework' }).first().click();

  await page.locator(SELECT_TURMA).waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(
    () => document.getElementById('consultarAtividadesHomework:opcao')?.options.length > 1,
    null, { timeout: 30000 },
  );
  await esperarAjaxOcioso(page);
}

// gera o relatorio de homework de uma turma+livro e retorna o buffer do PDF (ou null se o Athus
// disser que nao ha dados). Reaproveita o dialog se ele ja estiver aberto: o Athus mantem o dialog
// aberto depois de um download, mas recarrega a pagina (fechando-o) quando nao ha resultados.
async function gerarRelatorioHomework(page, codigo, livro) {
  if (!(await page.locator(SELECT_TURMA).isVisible().catch(() => false))) {
    await abrirDialogHomework(page);
  }

  // seleciona a turma pelo codigo (inicio do texto "codigo - curso - sala"), pois curso/sala
  // podem mudar no Athus e ficar diferentes do cache local
  const turmaSelect = page.locator(SELECT_TURMA);
  const turmaValue = await turmaSelect.evaluate((sel, cod) => {
    const opt = Array.from(sel.options).find((o) => o.textContent.trim().startsWith(cod + ' -'));
    return opt ? opt.value : null;
  }, String(codigo));
  if (turmaValue === null) throw new ErroApp('EF-305', `turma ${codigo}`);
  await comAjax(page, 'consultarAtividadesHomework:opcao', () => turmaSelect.selectOption(turmaValue));
  await page.selectOption(SELECT_LIVRO, { label: livro }); // nao dispara ajax

  return etapa('EF-306', `turma ${codigo}, livro ${livro}`, async () => {
    // remove avisos antigos do Athus (o "sem resultados" de uma turma anterior fica ~8 s na tela
    // e seria confundido com a resposta desta turma)
    await page.evaluate(() => document.querySelectorAll('#growl_container .ui-growl-item-container').forEach((e) => e.remove()));

    // quando a turma+livro nao tem nenhum dado, o Athus mostra um aviso de erro
    // em vez de baixar o PDF - tratamos isso como "sem dados", nao como falha
    const [resultado] = await Promise.all([
      Promise.race([
        page.waitForEvent('download', { timeout: 15000 }).then((d) => ({ tipo: 'download', d })),
        page.locator('#growl_container', { hasText: TEXTO_SEM_RESULTADOS }).waitFor({ timeout: 15000 })
          .then(() => ({ tipo: 'sem-resultados' })),
      ]),
      page.click('button:has-text("Gerar Relatório")'),
    ]);

    if (resultado.tipo === 'sem-resultados') return null;

    const stream = await resultado.d.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
  });
}

// volta para a pagina inicial do Athus (usado para recuperar a tela depois de um erro)
async function voltarParaInicio(page) {
  await abrirPagina(page, '/index');
}

// recebe o texto extraido do PDF e devolve uma lista de { licao, aluno, percentual }
// regra: uma linha e' nome de aluno somente se a linha seguinte bater com "N acertos de M"
// (evita ter que distinguir nomes de aluno das linhas de detalhe de erro, que sao texto livre)
function parseGradeLicoes(text) {
  const linhas = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const registros = [];

  let licaoAtual = null;
  let secaoAtual = null;

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];

    const matchLesson = linha.match(/^Lesson (\d+)$/);
    if (matchLesson) {
      licaoAtual = matchLesson[1];
      secaoAtual = null;
      continue;
    }

    const matchSection = linha.match(/^Section ([AB])$/);
    if (matchSection) {
      secaoAtual = matchSection[1];
      continue;
    }

    if (/^Extra Activities/.test(linha)) {
      licaoAtual = null;
      secaoAtual = null;
      continue;
    }

    const proxima = linhas[i + 1];
    const matchScore = proxima && proxima.match(/^(\d+) acertos de (\d+)$/);
    if (matchScore && licaoAtual && secaoAtual) {
      const acertos = Number(matchScore[1]);
      const total = Number(matchScore[2]);
      const percentual = total > 0 ? Math.round((acertos / total) * 100) : 0;
      registros.push({ licao: `${licaoAtual}${secaoAtual}`, aluno: linha, percentual });
      i++; // pula a linha de score, ja consumida
    }
  }

  return registros;
}

module.exports = {
  LIVROS_SUPORTADOS, abrirDialogHomework, gerarRelatorioHomework, voltarParaInicio, parseGradeLicoes, extractText,
};

const { extractText } = require('./pdf');

const LIVROS_SUPORTADOS = [
  'Beginners One', 'Beginners Two', 'Beginners Three', 'Beginners Four',
  'Intermediate One', 'Intermediate Two', 'Intermediate Three', 'Intermediate Four',
  'Advanced One', 'Advanced Two',
];

// le o campo "Livro" da tela de Cadastro de Turma para uma turma especifica
async function getLivroDaTurma(page, codigo) {
  const base = process.env.ATHUS_URL.replace(/\/$/, '');
  await page.goto(base + '/cadastro/turma', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const filterInput = page.locator('#tabelaConsultaTurma thead input').first();
  await filterInput.fill(String(codigo));
  await filterInput.press('Enter');
  await page.waitForTimeout(800);
  await page.locator('#tabelaConsultaTurma tbody tr').first().click();
  await page.waitForTimeout(300);
  await page.click('#botaoSelecionar');
  await page.waitForTimeout(1000);

  return page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('td, label, span'));
    const label = all.find((l) => l.textContent.trim().replace(/\s*\*$/, '') === 'Livro');
    if (!label) return null;
    const input = label.parentElement.querySelector('input');
    return input ? input.value.trim() : null;
  });
}

// abre o dialog "Atividades homework" (Relatorios > Pedagogico), seleciona turma+livro
// e gera o relatorio, retornando o buffer do PDF baixado
async function gerarRelatorioHomework(page, turmaLabel, livro) {
  const relatorios = page.locator('.ui-menuitem-text', { hasText: 'Relatórios' }).first();
  await relatorios.hover();
  await page.waitForTimeout(500);
  const relatoriosLi = relatorios.locator('xpath=ancestor::li[contains(@class,"ui-menuitem")][1]');
  const submenu = relatoriosLi.locator('.ui-menu-list').first();
  const pedagogico = submenu.locator('.ui-menuitem-text', { hasText: 'Pedagógico' }).first();
  await pedagogico.hover();
  await page.waitForTimeout(500);
  const leaf = page.locator('.ui-menuitem-text', { hasText: 'Atividades homework' }).first();
  await leaf.click();
  await page.waitForTimeout(1000);

  await page.selectOption('#consultarAtividadesHomework\\:opcao', { label: turmaLabel });
  await page.selectOption('#consultarAtividadesHomework\\:livro', { label: livro });
  await page.waitForTimeout(400);

  // quando a turma+livro nao tem nenhum dado, o Athus mostra um toast de erro
  // em vez de baixar o PDF - tratamos isso como "sem dados", nao como falha
  const [download] = await Promise.all([
    Promise.race([
      page.waitForEvent('download', { timeout: 15000 }).then((d) => ({ tipo: 'download', d })),
      page.locator('text=A consulta não obteve resultados').waitFor({ timeout: 15000 })
        .then(() => ({ tipo: 'sem-resultados' })),
    ]),
    page.click('button:has-text("Gerar Relatório")'),
  ]);

  if (download.tipo === 'sem-resultados') return null;

  const stream = await download.d.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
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

module.exports = { LIVROS_SUPORTADOS, getLivroDaTurma, gerarRelatorioHomework, parseGradeLicoes, extractText };

// Troca o livro de uma turma no Athus e já lança uma aula no Diário de aula, para o livro novo
// aparecer no app dos alunos (no Athus isso são dois passos manuais):
//   1. Cadastros > Turma: troca o campo "Livro" e salva
//   2. Pedagógico e Retenção > Diário de aula: carrega a turma (o Athus traz o livro novo e marca
//      todos os alunos como presentes), adiciona a lição 1A, data de hoje, e salva
// Cada passo é conferido relendo o Athus depois de salvar.
//
// opcoes.simular = true: faz todo o caminho (escolhe o livro, carrega a turma, adiciona a lição)
// mas NÃO clica em nenhum "Salvar" — nada é gravado no Athus. Usado para testar.

const { withLoggedInPage, openMenuItem, esperarAjaxOcioso, comAjax } = require('./erpClient');
const { gotoTurmaPage, abrirCadastroDaTurma, lerLivroDaPagina } = require('./turmas');
const { ErroApp, etapa } = require('./erros');

// livros oferecidos na tela (os mesmos nomes do Athus). Kids: Welcome/Explore; regular: os demais
const LIVROS = {
  Kids: ['Welcome 1', 'Welcome 2', 'Welcome 3', 'Explore 1', 'Explore 2', 'Explore 3', 'Explore 4', 'Explore 5', 'Explore 6'],
  Regular: [
    'Beginners One', 'Beginners Two', 'Beginners Three', 'Beginners Four',
    'Intermediate One', 'Intermediate Two', 'Intermediate Three', 'Intermediate Four',
    'Advanced One', 'Advanced Two',
  ],
};
const TODOS_OS_LIVROS = [...LIVROS.Kids, ...LIVROS.Regular];
const LICAO = '1A';

const hoje = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); // dd/mm/aaaa

// mensagens do growl (avisos do Athus) visíveis agora
function lerGrowl(page) {
  return page.$$eval('#growl_container .ui-growl-item', (els) =>
    els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean)).catch(() => []);
}
function limparGrowl(page) {
  return page.evaluate(() => document.querySelectorAll('#growl_container .ui-growl-item-container').forEach((e) => e.remove()));
}

// clica num botão do PrimeFaces e espera a resposta (ajax ou recarga da página, conforme o botão)
async function clicarEEsperar(page, botao) {
  const { id, ajax } = await botao.evaluate((b) => ({ id: b.id, ajax: /PrimeFaces\.ab\(/.test(b.getAttribute('onclick') || '') }));
  if (ajax && id) {
    await comAjax(page, id, () => botao.click());
  } else {
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }), botao.click()]);
    await esperarAjaxOcioso(page);
  }
}

// escolhe um item de um autocomplete do PrimeFaces pelo texto exato da sugestão
async function escolherNoAutocomplete(page, idBase, digitar, textoExato) {
  const input = page.locator(`#${idBase}_input`);
  await input.fill('');
  await input.pressSequentially(digitar, { delay: 40 });
  const itens = page.locator(`#${idBase}_panel li`);
  await itens.first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  await esperarAjaxOcioso(page);
  const textos = await itens.allInnerTexts();
  const i = textos.findIndex((t) => t.trim().replace(/\s+/g, ' ') === textoExato);
  if (i < 0) return false;
  await itens.nth(i).click();
  await esperarAjaxOcioso(page);
  return true;
}

// ---------- passo 1: cadastro da turma ----------
async function trocarLivroNoCadastro(page, codigo, livro, simular) {
  await etapa('EF-602', `turma ${codigo}`, async () => {
    await gotoTurmaPage(page);
    await abrirCadastroDaTurma(page, codigo);
  });
  const anterior = await lerLivroDaPagina(page);
  if (anterior === livro) throw new ErroApp('EF-603', `turma ${codigo} já está no ${livro}`);

  await etapa('EF-602', `turma ${codigo}`, async () => {
    const achou = await escolherNoAutocomplete(page, 'acLivroTurma', livro, livro);
    if (!achou) throw new ErroApp('EF-601', livro);
    const valor = await page.locator('#acLivroTurma_input').inputValue();
    if (valor !== livro) throw new Error(`campo Livro ficou "${valor}"`);
    if (simular) return;

    await limparGrowl(page);
    await clicarEEsperar(page, page.locator('button', { hasText: /^Salvar$/ }).first());
  });
  if (simular) return { anterior };

  // confere relendo o cadastro
  const avisos = await lerGrowl(page);
  await gotoTurmaPage(page);
  await abrirCadastroDaTurma(page, codigo);
  const gravado = await lerLivroDaPagina(page);
  if (gravado !== livro) {
    throw new ErroApp('EF-604', `turma ${codigo}: o Athus continua com "${gravado}"${avisos.length ? ` — Athus: ${avisos.join(' / ')}` : ''}`);
  }
  return { anterior };
}

// ---------- passo 2: diário de aula ----------
async function lancamentosDeHoje(page, codigo) {
  const data = hoje();
  const campoData = page.locator('#formLancamentoAula input.hasDatepicker').last();
  await campoData.fill(data);
  await clicarEEsperar(page, page.locator('#formLancamentoAula button', { hasText: /^Carregar lançamentos$/ }).first());
  const linhas = await page.$$eval('#tabelaConsultaLancamentoAula tbody tr', (trs) =>
    trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim())));
  return linhas.filter((c) => c.some((t) => t.startsWith(`${codigo} -`) || t === String(codigo))).length;
}

async function lancarAula(page, codigo, livro, simular) {
  let antes = 0;
  await etapa('EF-605', `turma ${codigo}`, async () => {
    await openMenuItem(page, ['Pedagógico e Retenção'], 'Diário de aula');
    await page.waitForLoadState('domcontentloaded');
    await esperarAjaxOcioso(page);
    antes = await lancamentosDeHoje(page, codigo); // só consulta (também roda na simulação)

    // turma + Carregar (o Athus preenche professor, livro e alunos presentes)
    const select = page.locator('#formLancamentoAula select').first();
    const valor = await select.evaluate((s, cod) => {
      const o = Array.from(s.options).find((x) => x.textContent.trim().startsWith(`${cod} -`));
      return o ? o.value : null;
    }, String(codigo));
    if (!valor) throw new ErroApp('EF-606', `turma ${codigo} não aparece no Diário de aula`);
    await select.selectOption(valor);
    await clicarEEsperar(page, page.locator('#formLancamentoAula button', { hasText: /^Carregar$/ }).first());

    const livroNoDiario = await page.locator('#acLivroTurma_input').inputValue();
    if (!simular && livroNoDiario !== livro) {
      throw new ErroApp('EF-606', `o Diário carregou o livro "${livroNoDiario}" em vez de "${livro}"`);
    }
    const dataAula = await page.locator('#formLancamentoAula input.hasDatepicker').first().inputValue();
    if (dataAula !== hoje()) throw new Error(`data da aula "${dataAula}" diferente de hoje (${hoje()})`);

    // lição 1A
    const achou = await escolherNoAutocomplete(page, 'acLicaoCodigo', LICAO, `${LICAO} - Lição ${LICAO}`);
    if (!achou) throw new Error(`lição ${LICAO} não encontrada no Athus`);
    await clicarEEsperar(page, page.locator('#formLancamentoAula a[title="Adicionar Lição"]').first());
    const licoes = await page.locator('#tbLicoes tbody tr').allInnerTexts();
    // a tabela de lições mostra só a descrição ("Lição 1A")
    if (!licoes.some((t) => t.trim().replace(/\s+/g, ' ').split(' Remover')[0].trim() === `Lição ${LICAO}`)) {
      throw new Error(`a lição ${LICAO} não entrou na lista (${licoes.join(' / ')})`);
    }
    if (simular) return;

    await limparGrowl(page);
    await clicarEEsperar(page, page.locator('#formLancamentoAula button', { hasText: /^Salvar$/ }).first());
  });

  const presentes = await page.$$eval('#dtAlunosPresentes_data input[type=checkbox]', (cs) => cs.filter((c) => c.checked).length).catch(() => null);
  if (simular) return { presentes };

  // confere: tem que existir um lançamento a mais hoje para a turma
  const avisos = await lerGrowl(page);
  const depois = await etapa('EF-607', `turma ${codigo}`, () => lancamentosDeHoje(page, codigo));
  if (depois <= antes) {
    throw new ErroApp('EF-607', `turma ${codigo}${avisos.length ? ` — Athus: ${avisos.join(' / ')}` : ''}`);
  }
  return { presentes };
}

async function mudarLivroDaTurma(codigo, livro, { simular = false, onEtapa = () => {} } = {}) {
  if (!TODOS_OS_LIVROS.includes(livro)) throw new ErroApp('EF-601', livro);
  return withLoggedInPage(async (page) => {
    page.on('dialog', (d) => d.dismiss());
    onEtapa({ etapa: 1, texto: 'Trocando o livro no cadastro da turma' });
    const { anterior } = await trocarLivroNoCadastro(page, codigo, livro, simular);
    onEtapa({ etapa: 2, texto: `Lançando a aula ${LICAO} no Diário de aula` });
    const { presentes } = await lancarAula(page, codigo, livro, simular);
    return { codigo: String(codigo), livroAnterior: anterior, livro, licao: LICAO, data: hoje(), presentes, simulado: simular };
  });
}

module.exports = { mudarLivroDaTurma, LIVROS, LICAO, lerGrowl, limparGrowl, clicarEEsperar };

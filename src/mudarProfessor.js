// Troca o professor de uma turma no Athus (Cadastros > Turma: campo "Professor" e Salvar).
// O resultado é conferido relendo o cadastro da turma depois de salvar.
//
// opcoes.simular = true: abre a turma e escolhe o professor novo, mas NÃO clica em "Salvar" —
// nada é gravado no Athus. Usado para testar.

const { withLoggedInPage, comAjax, esperarAjaxOcioso } = require('./erpClient');
const { gotoTurmaPage, abrirCadastroDaTurma, lerProfessorDaPagina } = require('./turmas');
const { lerGrowl, limparGrowl, clicarEEsperar } = require('./mudarLivro');
const { salvarProfessores } = require('./db');
const { ErroApp, etapa } = require('./erros');

const mesmoNome = (a, b) => String(a || '').trim() === String(b || '').trim();

async function abrirTurma(page, codigo) {
  await gotoTurmaPage(page);
  await abrirCadastroDaTurma(page, codigo);
  const campo = await lerProfessorDaPagina(page);
  if (!campo) throw new Error('campo "Professor" não encontrado no cadastro da turma');
  return campo;
}

async function mudarProfessorDaTurma(codigo, professor, { simular = false, onEtapa = () => {} } = {}) {
  if (!String(professor || '').trim()) throw new ErroApp('EF-701', '(vazio)');
  return withLoggedInPage(async (page) => {
    page.on('dialog', (d) => d.dismiss());

    onEtapa({ etapa: 1, texto: 'Abrindo o cadastro da turma' });
    const campo = await etapa('EF-702', `turma ${codigo}`, () => abrirTurma(page, codigo));
    salvarProfessores(campo.opcoes.map((p) => p.trim())); // aproveita para atualizar a lista da tela

    const valor = campo.opcoes.find((p) => mesmoNome(p, professor));
    if (!valor) throw new ErroApp('EF-701', professor);
    if (mesmoNome(campo.atual, valor)) throw new ErroApp('EF-703', `turma ${codigo} já é de ${valor.trim()}`);
    const anterior = campo.atual.trim();

    onEtapa({ etapa: 2, texto: 'Trocando o professor e salvando' });
    await etapa('EF-702', `turma ${codigo}`, async () => {
      // o Athus recarrega os horários do professor ao trocar (ajax no onchange do select)
      await comAjax(page, campo.id, () => page.locator(`[id="${campo.id}"]`).selectOption(valor));
      await esperarAjaxOcioso(page);
      const agora = await lerProfessorDaPagina(page);
      if (!agora || agora.atual !== valor) throw new Error(`campo Professor ficou "${agora && agora.atual}"`);
      if (simular) return;
      await limparGrowl(page);
      await clicarEEsperar(page, page.locator('button', { hasText: /^Salvar$/ }).first());
    });
    if (simular) return { codigo: String(codigo), professorAnterior: anterior, professor: valor.trim(), simulado: true };

    onEtapa({ etapa: 3, texto: 'Conferindo no Athus' });
    const avisos = await lerGrowl(page);
    const gravado = await etapa('EF-705', `turma ${codigo}`, () => abrirTurma(page, codigo));
    if (!mesmoNome(gravado.atual, valor)) {
      throw new ErroApp('EF-704', `turma ${codigo}: o Athus continua com "${gravado.atual.trim()}"${avisos.length ? ` — Athus: ${avisos.join(' / ')}` : ''}`);
    }
    return { codigo: String(codigo), professorAnterior: anterior, professor: valor.trim(), simulado: false };
  });
}

module.exports = { mudarProfessorDaTurma };

const express = require('express');
const router = express.Router();

const {
  getTurmas, getAlunosByTurma, getTurmaByCodigo, getTurmasComAlunos, getLastSync,
  getTurmaLicoesMeta, getTurmaLicoesMetaByCodigo, getTurmaLicoesGrid,
} = require('../db');
const { syncTurmas } = require('../syncTurmas');
const { syncTarefasParaTurmas } = require('../syncTarefas');
const { generateTurmaPdf, generateTodasTurmasPdf } = require('../pdfReport');
const { generateTarefasPdf } = require('../pdfReportTarefas');
const { gerarChamadaXlsx, gerarChamadasZip, nomeArquivo } = require('../chamada');
const { ErroApp, responderErro } = require('../erros');

function montarTurmaComGrade(codigo) {
  const turma = getTurmaByCodigo(codigo);
  if (!turma) return null;
  const meta = getTurmaLicoesMetaByCodigo(codigo);
  const { licoes, alunos, grid } = getTurmaLicoesGrid(codigo);
  return {
    ...turma,
    livro: meta ? meta.livro : null,
    lastSync: meta ? meta.last_sync : null,
    licoes,
    alunos,
    grid,
  };
}

let syncInProgress = false;
let syncProgresso = null; // { etapa, concluidas, total, atual } enquanto sincroniza turmas
let tarefasSyncInProgress = false;
let tarefasSyncProgresso = null; // { concluidas, total, atual } enquanto sincroniza

router.get('/turmas', (req, res) => {
  res.json(getTurmas());
});

router.get('/turmas/:codigo/alunos', (req, res) => {
  res.json(getAlunosByTurma(req.params.codigo));
});

// ?codigos=111,222 (opcional) filtra as turmas; sem o parametro, retorna todas
function codigosDaQuery(req) {
  return req.query.codigos ? String(req.query.codigos).split(',').filter(Boolean) : undefined;
}

router.get('/turmas-com-alunos', (req, res) => {
  res.json(getTurmasComAlunos(codigosDaQuery(req)));
});

router.get('/turmas/:codigo/pdf', async (req, res) => {
  const turma = getTurmaByCodigo(req.params.codigo);
  if (!turma) return responderErro(res, new ErroApp('EF-401', `turma ${req.params.codigo}`));

  try {
    const alunos = getAlunosByTurma(req.params.codigo);
    const buffer = await generateTurmaPdf({ ...turma, alunos });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="turma-${turma.codigo}.pdf"`,
    });
    res.send(buffer);
  } catch (err) {
    responderErro(res, err, 'EF-402');
  }
});

router.get('/turmas-com-alunos/pdf', async (req, res) => {
  const codigos = codigosDaQuery(req);
  const turmas = getTurmasComAlunos(codigos);
  if (codigos && !turmas.length) return responderErro(res, new ErroApp('EF-401', `turmas ${codigos.join(', ')}`));

  try {
    const buffer = await generateTodasTurmasPdf(turmas);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="turmas.pdf"',
    });
    res.send(buffer);
  } catch (err) {
    responderErro(res, err, 'EF-403');
  }
});

// chamada (xlsx): ?codigos=111 -> um .xlsx; ?codigos=111,222 ou sem codigos (todas) -> .zip com um xlsx por turma
router.get('/chamada/xlsx', async (req, res) => {
  const codigos = codigosDaQuery(req);
  const turmas = getTurmasComAlunos(codigos);
  if (codigos && !turmas.length) return responderErro(res, new ErroApp('EF-401', `turmas ${codigos.join(', ')}`));

  try {
    const itens = turmas.map((t) => ({ turma: t, alunos: t.alunos.map((a) => a.aluno) }));
    const unica = codigos && itens.length === 1;
    const buffer = unica ? await gerarChamadaXlsx(itens[0].turma, itens[0].alunos) : await gerarChamadasZip(itens);
    const nome = unica ? nomeArquivo(itens[0].turma) : 'chamadas.zip';
    res.set({
      'Content-Type': unica
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/zip',
      'Content-Disposition': `attachment; filename="${nome.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nome)}`,
    });
    res.send(buffer);
  } catch (err) {
    responderErro(res, err, 'EF-406');
  }
});

router.get('/sync/status', (req, res) => {
  res.json({ lastSync: getLastSync(), syncInProgress, progresso: syncProgresso });
});

router.post('/sync', async (req, res) => {
  if (syncInProgress) {
    return responderErro(res, new ErroApp('EF-201'));
  }
  syncInProgress = true;
  syncProgresso = null;
  try {
    const result = await syncTurmas((p) => { syncProgresso = p; });
    res.json({ ok: true, lastSync: getLastSync(), ...result });
  } catch (err) {
    responderErro(res, err, 'EF-900');
  } finally {
    syncInProgress = false;
    syncProgresso = null;
  }
});

router.get('/tarefas/turmas', (req, res) => {
  const turmas = getTurmas().filter((t) => t.curso !== 'Kids');
  const metaPorCodigo = new Map(getTurmaLicoesMeta().map((m) => [m.turma_codigo, m]));
  res.json(turmas.map((t) => {
    const meta = metaPorCodigo.get(t.codigo);
    return {
      ...t,
      alunos: getAlunosByTurma(t.codigo), // para a busca por aluno
      livro: meta ? meta.livro : null,
      suportado: meta ? !!meta.suportado : null,
      lastSync: meta ? meta.last_sync : null,
    };
  }));
});

router.get('/tarefas/:codigo/grid', (req, res) => {
  const turma = montarTurmaComGrade(req.params.codigo);
  if (!turma) return responderErro(res, new ErroApp('EF-401', `turma ${req.params.codigo}`));
  res.json(turma);
});

router.get('/tarefas/pdf', async (req, res) => {
  try {
    const codigos = req.query.codigos
      ? String(req.query.codigos).split(',')
      : getTurmas().filter((t) => t.curso !== 'Kids').map((t) => t.codigo);

    const turmas = codigos.map(montarTurmaComGrade).filter(Boolean);
    const buffer = await generateTarefasPdf(turmas);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="tarefas.pdf"',
    });
    res.send(buffer);
  } catch (err) {
    responderErro(res, err, 'EF-404');
  }
});

router.post('/tarefas/sync', async (req, res) => {
  if (tarefasSyncInProgress) {
    return responderErro(res, new ErroApp('EF-301'));
  }

  const { codigos } = req.body || {};
  const alvo = Array.isArray(codigos) && codigos.length
    ? codigos
    : getTurmas().filter((t) => t.curso !== 'Kids').map((t) => t.codigo);

  tarefasSyncInProgress = true;
  tarefasSyncProgresso = { concluidas: 0, total: alvo.length, atual: null };
  try {
    const resultado = await syncTarefasParaTurmas(alvo, (p) => { tarefasSyncProgresso = p; });
    res.json({ ok: true, resultado });
  } catch (err) {
    responderErro(res, err, 'EF-900');
  } finally {
    tarefasSyncInProgress = false;
    tarefasSyncProgresso = null;
  }
});

router.get('/tarefas/sync/status', (req, res) => {
  res.json({ syncInProgress: tarefasSyncInProgress, progresso: tarefasSyncProgresso });
});

module.exports = router;

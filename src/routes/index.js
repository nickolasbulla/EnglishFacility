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
let tarefasSyncInProgress = false;

router.get('/turmas', (req, res) => {
  res.json(getTurmas());
});

router.get('/turmas/:codigo/alunos', (req, res) => {
  res.json(getAlunosByTurma(req.params.codigo));
});

router.get('/turmas-com-alunos', (req, res) => {
  res.json(getTurmasComAlunos());
});

router.get('/turmas/:codigo/pdf', async (req, res) => {
  const turma = getTurmaByCodigo(req.params.codigo);
  if (!turma) return res.status(404).json({ error: 'Turma não encontrada.' });

  try {
    const alunos = getAlunosByTurma(req.params.codigo);
    const buffer = await generateTurmaPdf({ ...turma, alunos });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="turma-${turma.codigo}.pdf"`,
    });
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Falha ao gerar PDF da turma.' });
  }
});

router.get('/turmas-com-alunos/pdf', async (req, res) => {
  try {
    const turmas = getTurmasComAlunos();
    const buffer = await generateTodasTurmasPdf(turmas);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="turmas.pdf"',
    });
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Falha ao gerar PDF das turmas.' });
  }
});

router.get('/sync/status', (req, res) => {
  res.json({ lastSync: getLastSync(), syncInProgress });
});

router.post('/sync', async (req, res) => {
  if (syncInProgress) {
    return res.status(409).json({ error: 'Já existe uma sincronização em andamento.' });
  }
  syncInProgress = true;
  try {
    const result = await syncTurmas();
    res.json({ ok: true, lastSync: getLastSync(), ...result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Falha ao sincronizar com o Athus.' });
  } finally {
    syncInProgress = false;
  }
});

router.get('/tarefas/turmas', (req, res) => {
  const turmas = getTurmas().filter((t) => t.curso !== 'Kids');
  const metaPorCodigo = new Map(getTurmaLicoesMeta().map((m) => [m.turma_codigo, m]));
  res.json(turmas.map((t) => {
    const meta = metaPorCodigo.get(t.codigo);
    return {
      ...t,
      livro: meta ? meta.livro : null,
      suportado: meta ? !!meta.suportado : null,
      lastSync: meta ? meta.last_sync : null,
    };
  }));
});

router.get('/tarefas/:codigo/grid', (req, res) => {
  const turma = montarTurmaComGrade(req.params.codigo);
  if (!turma) return res.status(404).json({ error: 'Turma não encontrada.' });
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
    console.error(err);
    res.status(500).json({ error: 'Falha ao gerar PDF de tarefas.' });
  }
});

router.post('/tarefas/sync', async (req, res) => {
  if (tarefasSyncInProgress) {
    return res.status(409).json({ error: 'Já existe uma sincronização de tarefas em andamento.' });
  }

  const { codigos } = req.body || {};
  const alvo = Array.isArray(codigos) && codigos.length
    ? codigos
    : getTurmas().filter((t) => t.curso !== 'Kids').map((t) => t.codigo);

  tarefasSyncInProgress = true;
  try {
    const resultado = await syncTarefasParaTurmas(alvo);
    res.json({ ok: true, resultado });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Falha ao sincronizar tarefas com o Athus.' });
  } finally {
    tarefasSyncInProgress = false;
  }
});

router.get('/tarefas/sync/status', (req, res) => {
  res.json({ syncInProgress: tarefasSyncInProgress });
});

module.exports = router;

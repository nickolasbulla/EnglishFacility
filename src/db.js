const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

const db = new Database(path.join(dataDir, 'athus.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS turmas (
    codigo TEXT PRIMARY KEY,
    curso TEXT,
    sala TEXT,
    vagas TEXT,
    vagasDisp TEXT,
    professor TEXT,
    ativo TEXT
  );
  CREATE TABLE IF NOT EXISTS turma_alunos (
    turma_codigo TEXT,
    aluno TEXT,
    data_nascimento TEXT,
    FOREIGN KEY (turma_codigo) REFERENCES turmas(codigo)
  );
  CREATE TABLE IF NOT EXISTS sync_meta (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS turma_licoes (
    turma_codigo TEXT,
    licao TEXT,
    aluno TEXT,
    percentual INTEGER,
    FOREIGN KEY (turma_codigo) REFERENCES turmas(codigo)
  );
  CREATE TABLE IF NOT EXISTS turma_licoes_meta (
    turma_codigo TEXT PRIMARY KEY,
    livro TEXT,
    suportado INTEGER,
    last_sync TEXT
  );
`);

// substitui todo o conteudo das tabelas de turmas/alunos por um snapshot novo, numa transacao
const replaceTurmasData = db.transaction((turmasComAlunos) => {
  db.prepare('DELETE FROM turma_alunos').run();
  db.prepare('DELETE FROM turmas').run();

  const insertTurma = db.prepare(`
    INSERT INTO turmas (codigo, curso, sala, vagas, vagasDisp, professor, ativo)
    VALUES (@codigo, @curso, @sala, @vagas, @vagasDisp, @professor, @ativo)
  `);
  const insertAluno = db.prepare(`
    INSERT INTO turma_alunos (turma_codigo, aluno, data_nascimento) VALUES (?, ?, ?)
  `);

  for (const turma of turmasComAlunos) {
    insertTurma.run(turma);
    for (const a of turma.alunos) {
      insertAluno.run(turma.codigo, a.aluno, a.dataNascimento);
    }
  }

  db.prepare('INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)')
    .run('lastSync', new Date().toISOString());
});

function getTurmas() {
  return db.prepare('SELECT * FROM turmas ORDER BY curso, codigo').all();
}

function getAlunosByTurma(codigo) {
  return db.prepare('SELECT aluno, data_nascimento AS dataNascimento FROM turma_alunos WHERE turma_codigo = ?').all(codigo);
}

function getTurmaByCodigo(codigo) {
  return db.prepare('SELECT * FROM turmas WHERE codigo = ?').get(codigo);
}

function getTurmasComAlunos() {
  const turmas = getTurmas();
  return turmas.map((t) => ({ ...t, alunos: getAlunosByTurma(t.codigo) }));
}

function getLastSync() {
  const row = db.prepare('SELECT value FROM sync_meta WHERE key = ?').get('lastSync');
  return row ? row.value : null;
}

// substitui a grade de licoes de uma turma especifica (mantem as demais turmas intactas)
const replaceTurmaLicoes = db.transaction((turmaCodigo, livro, suportado, registros) => {
  db.prepare('DELETE FROM turma_licoes WHERE turma_codigo = ?').run(turmaCodigo);

  const insert = db.prepare(`
    INSERT INTO turma_licoes (turma_codigo, licao, aluno, percentual) VALUES (?, ?, ?, ?)
  `);
  for (const r of registros) {
    insert.run(turmaCodigo, r.licao, r.aluno, r.percentual);
  }

  db.prepare(`
    INSERT INTO turma_licoes_meta (turma_codigo, livro, suportado, last_sync)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(turma_codigo) DO UPDATE SET livro = excluded.livro, suportado = excluded.suportado, last_sync = excluded.last_sync
  `).run(turmaCodigo, livro, suportado ? 1 : 0, new Date().toISOString());
});

function getTurmaLicoesMeta() {
  return db.prepare('SELECT * FROM turma_licoes_meta').all();
}

function getTurmaLicoesMetaByCodigo(codigo) {
  return db.prepare('SELECT * FROM turma_licoes_meta WHERE turma_codigo = ?').get(codigo);
}

// numero da ultima licao de cada livro (padrao 8, com excecoes abaixo)
const ULTIMA_LICAO_POR_LIVRO = {
  'Beginners One': 9,
};
const ULTIMA_LICAO_PADRAO = 8;

function getTurmaLicoesGrid(codigo) {
  const meta = getTurmaLicoesMetaByCodigo(codigo);
  const registros = db.prepare('SELECT licao, aluno, percentual FROM turma_licoes WHERE turma_codigo = ?').all(codigo);

  // colunas = todos os alunos ativos da turma (mesmo os que ainda nao fizeram nenhuma licao)
  const alunos = getAlunosByTurma(codigo).map((a) => a.aluno).sort();
  const alunosAtivos = new Set(alunos);

  // linhas = todas as licoes do livro da turma (1A ate a ultima licao do livro), nao so as que tem dados
  const licoes = [];
  if (meta && meta.livro) {
    const ultimaLicao = ULTIMA_LICAO_POR_LIVRO[meta.livro] || ULTIMA_LICAO_PADRAO;
    for (let n = 1; n <= ultimaLicao; n++) {
      licoes.push(`${n}A`, `${n}B`);
    }
  }

  const grid = {};
  for (const r of registros) {
    if (!alunosAtivos.has(r.aluno)) continue; // ignora registros de alunos que nao estao mais ativos
    grid[r.licao] = grid[r.licao] || {};
    grid[r.licao][r.aluno] = r.percentual;
  }

  return { licoes, alunos, grid };
}

module.exports = {
  replaceTurmasData,
  getTurmas,
  getAlunosByTurma,
  getTurmaByCodigo,
  getTurmasComAlunos,
  getLastSync,
  replaceTurmaLicoes,
  getTurmaLicoesMeta,
  getTurmaLicoesMetaByCodigo,
  getTurmaLicoesGrid,
};

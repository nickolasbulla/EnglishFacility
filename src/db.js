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

// migracao: livro da turma (lido do cadastro da turma nas sincronizacoes de turmas e de tarefas;
// usado pela chamada, que inclui turmas Kids, fora da sincronizacao de tarefas)
if (!db.prepare('PRAGMA table_info(turmas)').all().some((c) => c.name === 'livro')) {
  db.exec('ALTER TABLE turmas ADD COLUMN livro TEXT');
}

// migracao: aluno escolhido na tela de Chamada para dar nome ao arquivo ("324846 - Fulano.xlsx").
// Escolha do usuario, nao vem do Athus: o upsert da sincronizacao nao mexe nessa coluna
if (!db.prepare('PRAGMA table_info(turmas)').all().some((c) => c.name === 'aluno_arquivo')) {
  db.exec('ALTER TABLE turmas ADD COLUMN aluno_arquivo TEXT');
}

// substitui o conteudo de turmas/alunos por um snapshot novo, numa transacao.
// turmas sao atualizadas no lugar (upsert) em vez de apagadas, pois turma_licoes tem FK para turmas;
// turmas que sumiram do Athus sao removidas junto com os dados de tarefas delas
const replaceTurmasData = db.transaction((turmasComAlunos) => {
  db.prepare('DELETE FROM turma_alunos').run();

  const codigosNovos = new Set(turmasComAlunos.map((t) => String(t.codigo)));
  const removidas = db.prepare('SELECT codigo FROM turmas').all()
    .map((r) => r.codigo)
    .filter((codigo) => !codigosNovos.has(String(codigo)));
  for (const codigo of removidas) {
    db.prepare('DELETE FROM turma_licoes WHERE turma_codigo = ?').run(codigo);
    db.prepare('DELETE FROM turma_licoes_meta WHERE turma_codigo = ?').run(codigo);
    db.prepare('DELETE FROM turmas WHERE codigo = ?').run(codigo);
  }

  const insertTurma = db.prepare(`
    INSERT INTO turmas (codigo, curso, sala, vagas, vagasDisp, professor, ativo, livro)
    VALUES (@codigo, @curso, @sala, @vagas, @vagasDisp, @professor, @ativo, @livro)
    ON CONFLICT(codigo) DO UPDATE SET
      curso = excluded.curso, sala = excluded.sala, vagas = excluded.vagas,
      vagasDisp = excluded.vagasDisp, professor = excluded.professor, ativo = excluded.ativo,
      livro = excluded.livro
  `);
  const insertAluno = db.prepare(`
    INSERT INTO turma_alunos (turma_codigo, aluno, data_nascimento) VALUES (?, ?, ?)
  `);

  for (const turma of turmasComAlunos) {
    insertTurma.run({ livro: null, ...turma });
    for (const a of turma.alunos) {
      insertAluno.run(turma.codigo, a.aluno, a.dataNascimento);
    }
  }

  db.prepare('INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)')
    .run('lastSync', new Date().toISOString());
  db.prepare('INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)')
    .run('datasNascimentoVersao', VERSAO_DATAS_NASCIMENTO);
});

// atualiza uma unica turma (dados + lista de alunos) com o que foi lido agora do Athus.
// Usado pela sincronizacao de tarefas para manter alunos novos/desistentes/transferidos em dia
// sem precisar da sincronizacao completa de turmas. alunos: [{ aluno, dataNascimento }]
const atualizarTurmaEAlunos = db.transaction((turma, alunos) => {
  db.prepare(`
    UPDATE turmas SET curso = @curso, sala = @sala, vagas = @vagas, vagasDisp = @vagasDisp,
      professor = @professor, ativo = @ativo, livro = @livro
    WHERE codigo = @codigo
  `).run({ livro: null, ...turma });
  db.prepare('DELETE FROM turma_alunos WHERE turma_codigo = ?').run(turma.codigo);
  const insert = db.prepare('INSERT INTO turma_alunos (turma_codigo, aluno, data_nascimento) VALUES (?, ?, ?)');
  for (const a of alunos) insert.run(turma.codigo, a.aluno, a.dataNascimento);
});

// ordem padrao de TODAS as listas do sistema (feita so aqui, no ponto unico de leitura):
// - turmas: pelo curso como aparece na tela ("Light ( um ano)" junto com "Light"), depois pelo codigo
// - alunos: alfabetica em portugues (ignora acento e maiuscula)
const ordemTexto = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
const cursoExibido = (curso) => String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();

function getTurmas() {
  return db.prepare('SELECT * FROM turmas').all().sort((a, b) =>
    ordemTexto.compare(cursoExibido(a.curso), cursoExibido(b.curso)) || ordemTexto.compare(String(a.codigo), String(b.codigo)));
}

function getAlunosByTurma(codigo) {
  return db.prepare('SELECT aluno, data_nascimento AS dataNascimento FROM turma_alunos WHERE turma_codigo = ?').all(codigo)
    .sort((a, b) => ordemTexto.compare(a.aluno, b.aluno));
}

function getTurmaByCodigo(codigo) {
  return db.prepare('SELECT * FROM turmas WHERE codigo = ?').get(codigo);
}

// codigos (opcional): lista de codigos para filtrar; sem ela, retorna todas as turmas
function getTurmasComAlunos(codigos) {
  let turmas = getTurmas();
  if (codigos) {
    const filtro = new Set(codigos.map(String));
    turmas = turmas.filter((t) => filtro.has(String(t.codigo)));
  }
  return turmas.map((t) => ({ ...t, alunos: getAlunosByTurma(t.codigo) }));
}

// datas de nascimento ja conhecidas do ultimo sync (nome do aluno -> data); usado para so
// buscar no Athus os alunos novos ou que ficaram sem data
//
// as datas salvas por versoes antigas do sync nao sao confiaveis (o codigo antigo as vezes lia o
// resultado da busca anterior e gravava a data de outro aluno). So reaproveita depois que um sync
// com o codigo corrigido gravou tudo (marcado em sync_meta por replaceTurmasData)
const VERSAO_DATAS_NASCIMENTO = '2';

function getDatasNascimentoConhecidas() {
  const versao = db.prepare('SELECT value FROM sync_meta WHERE key = ?').get('datasNascimentoVersao');
  if (!versao || versao.value !== VERSAO_DATAS_NASCIMENTO) return new Map();

  const rows = db.prepare(`
    SELECT aluno, data_nascimento FROM turma_alunos
    WHERE data_nascimento IS NOT NULL AND data_nascimento <> ''
  `).all();
  return new Map(rows.map((r) => [r.aluno, r.data_nascimento]));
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
  const alunos = getAlunosByTurma(codigo).map((a) => a.aluno);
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

// grava o livro novo depois de uma troca feita pelo sistema (o Athus já foi conferido)
function atualizarLivroDaTurma(codigo, livro) {
  db.prepare('UPDATE turmas SET livro = ? WHERE codigo = ?').run(livro, String(codigo));
}

// aluno que dá nome ao arquivo de chamada da turma (null = volta ao padrão)
function salvarAlunoArquivo(codigo, aluno) {
  db.prepare('UPDATE turmas SET aluno_arquivo = ? WHERE codigo = ?').run(aluno || null, String(codigo));
}

// grava o professor novo depois de uma troca feita pelo sistema (o Athus já foi conferido)
function atualizarProfessorDaTurma(codigo, professor) {
  db.prepare('UPDATE turmas SET professor = ? WHERE codigo = ?').run(professor, String(codigo));
}

// professores do Athus (opções do campo Professor do cadastro de turma), lidos na sincronização
// de turmas e a cada troca de professor
function salvarProfessores(lista) {
  if (!lista || !lista.length) return;
  db.prepare('INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run('professores', JSON.stringify(lista));
}

// lista para a tela: a salva do Athus + os professores das turmas (caso a lista ainda não tenha
// sido lida), em ordem alfabética; "Sem professor" vai para o fim
function getProfessores() {
  const row = db.prepare('SELECT value FROM sync_meta WHERE key = ?').get('professores');
  const doAthus = row ? JSON.parse(row.value) : [];
  const dasTurmas = db.prepare('SELECT DISTINCT professor FROM turmas WHERE professor IS NOT NULL').all().map((r) => r.professor);
  const sem = (p) => /^sem professor$/i.test(p);
  return [...new Set([...doAthus, ...dasTurmas].map((p) => String(p).trim()).filter(Boolean))]
    .sort((a, b) => sem(a) - sem(b) || ordemTexto.compare(a, b));
}

module.exports = {
  replaceTurmasData,
  atualizarLivroDaTurma,
  atualizarProfessorDaTurma,
  salvarAlunoArquivo,
  salvarProfessores,
  getProfessores,
  getTurmas,
  getAlunosByTurma,
  getTurmaByCodigo,
  getTurmasComAlunos,
  atualizarTurmaEAlunos,
  getDatasNascimentoConhecidas,
  getLastSync,
  replaceTurmaLicoes,
  getTurmaLicoesMeta,
  getTurmaLicoesMetaByCodigo,
  getTurmaLicoesGrid,
};

// Relatório de chamada (xlsx) por turma, gerado a partir dos modelos da escola em modelos/:
//   chamada.xlsx      - turmas regulares (Light, Hi, Top, Vip Lab...)
//   chamada-kids.xlsx - turmas Kids (ficha diferente: 12 linhas, "(x) Kids" já marcado)
// Nas duas: aba Plan1 = presença/lições, aba Plan2 = notas/histórico.
// Preenche: primeiro nome do professor, número da turma, livro e os alunos em ordem
// alfabética (mesma ordem nas duas abas). Sempre A4 paisagem, ajustado a 1 folha por aba.
//
// Nomes sempre na fonte do modelo; nome maior que a coluna fica cortado na borda. O Excel só
// corta o texto se a célula vizinha não estiver vazia (senão o nome invade a grade), por isso a
// primeira célula à direita do nome recebe um espaço (invisível na impressão) — os próprios
// modelos da escola já usavam esse recurso.
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { ErroApp } = require('./erros');

const PASTA_MODELOS = path.join(__dirname, '..', 'modelos');

const MODELOS = {
  regular: {
    arquivo: 'chamada.xlsx',
    linhasAlunos: 13,
    fonteNome: 11,
    abas: {
      Plan1: { primeiraLinha: 8, colunaNome: 'B', colunaVizinha: 'H', areaImpressao: 'A1:AK35' },
      Plan2: { primeiraLinha: 3, colunaNome: 'B', colunaVizinha: 'C', areaImpressao: 'A1:AG27' },
    },
  },
  kids: {
    arquivo: 'chamada-kids.xlsx',
    linhasAlunos: 12,
    fonteNome: 12,
    abas: {
      Plan1: { primeiraLinha: 8, colunaNome: 'B', colunaVizinha: 'H', areaImpressao: 'A1:AK33' },
      Plan2: { primeiraLinha: 3, colunaNome: 'B', colunaVizinha: 'I', areaImpressao: 'A1:AK28' },
    },
  },
};

// cabeçalho (igual nos dois modelos, aba Plan1)
const CELULA_PROFESSOR = 'H1';
const CELULA_TURMA = 'H2';
const CELULA_LIVRO = 'X1';

function modeloDaTurma(turma) {
  return /^kids$/i.test(String(turma.curso || '').trim()) ? MODELOS.kids : MODELOS.regular;
}

function primeiroNome(professor) {
  const nome = String(professor || '').trim();
  if (!nome || /^sem professor$/i.test(nome)) return '';
  return nome.split(/\s+/)[0];
}

function ordenarAlunos(alunos) {
  return [...alunos].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
}

// aluno que dá nome ao arquivo: o escolhido na tela (turma.aluno_arquivo), se ainda estiver na
// turma; senão o primeiro em ordem alfabética. alunos: [nomes]
function alunoDoArquivo(turma, alunos) {
  if (turma.aluno_arquivo && alunos.includes(turma.aluno_arquivo)) return turma.aluno_arquivo;
  return ordenarAlunos(alunos)[0] || '';
}

// nome do arquivo: "838680 - Fulano de Tal.xlsx" (só o número se a turma não tem alunos)
function nomeArquivo(turma, alunos) {
  const aluno = alunoDoArquivo(turma, alunos).replace(/[\\/:*?"<>|]/g, '').trim();
  return `${turma.codigo}${aluno ? ` - ${aluno}` : ''}.xlsx`;
}

// turma: { codigo, curso, professor, livro }, alunos: [nomes]. Retorna Buffer do xlsx.
async function gerarChamadaXlsx(turma, alunos) {
  const modelo = modeloDaTurma(turma);
  if (alunos.length > modelo.linhasAlunos) {
    throw new ErroApp('EF-405', `turma ${turma.codigo}: ${alunos.length} alunos, o modelo ${modelo.arquivo} tem ${modelo.linhasAlunos} linhas`);
  }
  const arquivoModelo = path.join(PASTA_MODELOS, modelo.arquivo);
  if (!fs.existsSync(arquivoModelo)) throw new ErroApp('EF-004', arquivoModelo);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(arquivoModelo);
  const abas = Object.keys(modelo.abas).map((nome) => wb.getWorksheet(nome));
  if (abas.some((ws) => !ws)) throw new ErroApp('EF-004', `abas Plan1/Plan2 não encontradas em ${modelo.arquivo}`);
  const [plan1] = abas;

  plan1.getCell(CELULA_PROFESSOR).value = `Teacher: ${primeiroNome(turma.professor)}`;
  plan1.getCell(CELULA_TURMA).value = `Group: ${turma.codigo}`;
  plan1.getCell(CELULA_LIVRO).value = `Book: ${turma.livro || ''}`;

  const nomes = ordenarAlunos(alunos);
  for (const ws of abas) {
    const cfg = modelo.abas[ws.name];
    for (let i = 0; i < modelo.linhasAlunos; i++) {
      const linha = cfg.primeiraLinha + i;
      const c = ws.getCell(`${cfg.colunaNome}${linha}`);
      c.value = nomes[i] || null;
      c.font = { ...(c.font || {}), name: 'Calibri', size: modelo.fonteNome };
      c.alignment = { ...(c.alignment || {}), vertical: 'middle', wrapText: false, shrinkToFit: false };
      const vizinha = ws.getCell(`${cfg.colunaVizinha}${linha}`);
      if (vizinha.value === null || vizinha.value === undefined || vizinha.value === '') vizinha.value = ' ';
    }
    ws.pageSetup.printArea = cfg.areaImpressao;
    Object.assign(ws.pageSetup, { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 });
  }

  wb.title = `Chamada ${turma.codigo}`;
  wb.modified = new Date();
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// várias turmas -> .zip com um xlsx por turma. itens: [{ turma, alunos }]
async function gerarChamadasZip(itens) {
  const zip = new JSZip();
  for (const { turma, alunos } of itens) {
    zip.file(nomeArquivo(turma, alunos),await gerarChamadaXlsx(turma, alunos));
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// limite de alunos por turma conforme o modelo (usado pela tela para avisar antes de gerar)
function linhasDoModelo(turma) {
  return modeloDaTurma(turma).linhasAlunos;
}

module.exports = {
  gerarChamadaXlsx, gerarChamadasZip, nomeArquivo, alunoDoArquivo, primeiroNome, ordenarAlunos, linhasDoModelo,
};

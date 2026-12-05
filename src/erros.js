// Catalogo de erros do sistema. Cada erro tem um codigo fixo (EF-xxx) documentado em ERROS.md
// na raiz do projeto. Ao adicionar um codigo aqui, documente-o tambem em ERROS.md.
//
// Faixas:
//   EF-0xx  configuracao / inicializacao
//   EF-1xx  conexao com o Athus
//   EF-2xx  sincronizacao de turmas
//   EF-3xx  sincronizacao de tarefas
//   EF-4xx  consultas e geracao de PDF
//   EF-5xx  tela (navegador) - definidos em public/erros.js
//   EF-6xx  troca de livro (grava no Athus)
//   EF-7xx  troca de professor (grava no Athus)
//   EF-9xx  inesperados

const ERROS = {
  'EF-001': { status: 500, mensagem: 'Configuração incompleta: faltam variáveis no arquivo .env.' },
  'EF-002': { status: 500, mensagem: 'Não foi possível abrir o navegador automatizado (Playwright).' },
  'EF-003': { status: 500, mensagem: 'A porta do servidor já está em uso.' },
  'EF-004': { status: 500, mensagem: 'Modelo da chamada (pasta modelos/) ausente ou inválido.' },

  'EF-101': { status: 502, mensagem: 'Não foi possível acessar o Athus.' },
  'EF-102': { status: 502, mensagem: 'Login no Athus recusado (usuário ou senha inválidos).' },
  'EF-103': { status: 502, mensagem: 'Falha ao fazer login no Athus.' },

  'EF-201': { status: 409, mensagem: 'Já existe uma sincronização de turmas em andamento.' },
  'EF-202': { status: 502, mensagem: 'Falha ao ler a lista de turmas no Athus.' },
  'EF-203': { status: 502, mensagem: 'Falha ao ler os alunos de uma turma no Athus.' },
  'EF-204': { status: 502, mensagem: 'Falha ao abrir o cadastro de alunos no Athus.' },
  'EF-205': { status: 502, mensagem: 'Falha ao buscar a data de nascimento de um aluno no Athus.' },
  'EF-206': { status: 500, mensagem: 'Falha ao salvar as turmas no banco local.' },

  'EF-301': { status: 409, mensagem: 'Já existe uma sincronização de tarefas em andamento.' },
  'EF-302': { status: 404, mensagem: 'Turma não encontrada nos dados salvos — sincronize as turmas primeiro.' },
  'EF-303': { status: 502, mensagem: 'Falha ao ler o livro e os alunos da turma no Athus.' },
  'EF-304': { status: 502, mensagem: 'Falha ao abrir o relatório "Atividades homework" no Athus.' },
  'EF-305': { status: 404, mensagem: 'Turma não encontrada no relatório "Atividades homework" do Athus.' },
  'EF-306': { status: 502, mensagem: 'O Athus não gerou o PDF do relatório de homework.' },
  'EF-307': { status: 500, mensagem: 'Falha ao ler o PDF do relatório de homework.' },
  'EF-308': { status: 500, mensagem: 'Falha ao salvar os dados da turma (alunos ou tarefas) no banco local.' },
  'EF-309': { status: 404, mensagem: 'Turma não encontrada no cadastro de turmas do Athus (excluída?).' },

  'EF-401': { status: 404, mensagem: 'Turma não encontrada.' },
  'EF-402': { status: 500, mensagem: 'Falha ao gerar o PDF da turma.' },
  'EF-403': { status: 500, mensagem: 'Falha ao gerar o PDF das turmas (selecionadas ou todas).' },
  'EF-404': { status: 500, mensagem: 'Falha ao gerar o PDF de tarefas.' },
  'EF-405': { status: 422, mensagem: 'A turma tem mais alunos do que as linhas do modelo de chamada (13 regular, 12 Kids).' },
  'EF-406': { status: 500, mensagem: 'Falha ao gerar o XLSX da chamada.' },
  'EF-407': { status: 422, mensagem: 'O aluno escolhido para o nome do arquivo não está nessa turma.' },

  'EF-601': { status: 422, mensagem: 'Livro não reconhecido (fora da lista do sistema ou inexistente no Athus).' },
  'EF-602': { status: 502, mensagem: 'Falha ao trocar o livro no cadastro da turma no Athus. Nada foi gravado.' },
  'EF-603': { status: 409, mensagem: 'A turma já está nesse livro.' },
  'EF-604': { status: 502, mensagem: 'O Athus não gravou o livro novo no cadastro da turma. A aula não foi lançada.' },
  'EF-605': { status: 502, mensagem: 'O livro foi trocado, mas falhou o lançamento da aula no Diário de aula.' },
  'EF-606': { status: 502, mensagem: 'O livro foi trocado, mas o Diário de aula não carregou a turma corretamente. A aula não foi lançada.' },
  'EF-607': { status: 502, mensagem: 'O livro foi trocado, mas o Athus não confirmou o lançamento da aula.' },
  'EF-608': { status: 409, mensagem: 'Já existe uma troca de livro ou uma sincronização de turmas em andamento.' },

  'EF-701': { status: 422, mensagem: 'Professor não encontrado na lista do Athus.' },
  'EF-702': { status: 502, mensagem: 'Falha ao trocar o professor no cadastro da turma no Athus. Nada foi gravado.' },
  'EF-703': { status: 409, mensagem: 'A turma já é desse professor.' },
  'EF-704': { status: 502, mensagem: 'O Athus não gravou o professor novo no cadastro da turma.' },
  'EF-705': { status: 502, mensagem: 'O professor foi salvo no Athus, mas não foi possível conferir.' },
  'EF-706': { status: 409, mensagem: 'Já existe uma alteração no Athus ou uma sincronização de turmas em andamento.' },

  'EF-900': { status: 500, mensagem: 'Erro inesperado no servidor.' },
};

class ErroApp extends Error {
  // detalhe: complemento opcional da mensagem (ex.: "turma 324862"); causa: erro original
  constructor(codigo, detalhe, causa) {
    const def = ERROS[codigo] || ERROS['EF-900'];
    super(`[${codigo}] ${def.mensagem}${detalhe ? ` (${detalhe})` : ''}`, causa ? { cause: causa } : undefined);
    this.name = 'ErroApp';
    this.codigo = codigo;
    this.status = def.status;
    this.mensagemBase = def.mensagem;
    this.detalhe = detalhe || null;
  }

  toJSON() {
    return { codigo: this.codigo, error: this.mensagemBase, detalhe: this.detalhe };
  }
}

// executa fn; se falhar com um erro que ainda nao tem codigo, envolve no codigo da etapa
async function etapa(codigo, detalhe, fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ErroApp) throw err;
    throw new ErroApp(codigo, detalhe, err);
  }
}

function comoErroApp(err, codigoPadrao = 'EF-900') {
  return err instanceof ErroApp ? err : new ErroApp(codigoPadrao, null, err);
}

// escreve no console do servidor: "[EF-xxx] mensagem (detalhe)" + a causa original
function logErro(err) {
  console.error(err.message);
  if (err.cause) {
    const causa = err.cause.message || String(err.cause);
    console.error('  causa:', causa.split('\n')[0]);
    if (err.cause.stack) console.error(err.cause.stack.split('\n').slice(1, 4).join('\n'));
  }
}

// responde a requisicao HTTP com o erro no formato { codigo, error, detalhe }
function responderErro(res, err, codigoPadrao) {
  const e = comoErroApp(err, codigoPadrao);
  logErro(e);
  res.status(e.status).json(e.toJSON());
}

module.exports = { ERROS, ErroApp, etapa, comoErroApp, logErro, responderErro };

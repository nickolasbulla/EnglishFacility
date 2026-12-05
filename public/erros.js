// Erros da tela (EF-5xx) e formatacao das mensagens de erro com codigo.
// Os codigos estao documentados em ERROS.md na raiz do projeto.
const ERROS_TELA = {
  'EF-501': 'Não foi possível conectar ao servidor. Verifique se ele está rodando.',
  'EF-502': 'Falha ao carregar os dados iniciais da página de turmas.',
  'EF-503': 'Falha ao buscar os alunos das turmas.',
  'EF-504': 'Falha ao carregar a lista de turmas da página de tarefas.',
  'EF-505': 'Falha ao carregar a grade de tarefas da turma.',
  'EF-506': 'Resposta inválida do servidor.',
  'EF-507': 'Falha ao pedir a troca de livro ao servidor.',
  'EF-508': 'Falha ao pedir a troca de professor ao servidor.',
  'EF-509': 'Falha ao salvar o aluno que dá nome ao arquivo de chamada.',
};

class ErroTela extends Error {
  constructor(codigo, mensagem, detalhe) {
    super(mensagem || ERROS_TELA[codigo] || 'Erro inesperado.');
    this.codigo = codigo;
    this.detalhe = detalhe || null;
  }
}

// fetch que transforma falhas em ErroTela com codigo:
// servidor fora do ar -> EF-501; resposta de erro da API -> codigo enviado pelo servidor (EF-0xx..4xx, 9xx)
async function fetchApi(url, opcoes, codigoPadrao) {
  let res;
  try {
    res = await fetch(url, opcoes);
  } catch {
    throw new ErroTela('EF-501');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (data && data.codigo) throw new ErroTela(data.codigo, data.error, data.detalhe);
    throw new ErroTela(codigoPadrao, undefined, `HTTP ${res.status}`);
  }
  if (data === null) throw new ErroTela('EF-506');
  return data;
}

// partes do erro para exibir: { codigo, mensagem, detalhe, dica }.
// dicaServidor: acrescenta "detalhes no console do servidor" quando o erro veio do servidor (nao EF-5xx)
function dadosErro(err, codigoPadrao, { dicaServidor = false } = {}) {
  const codigo = err.codigo || codigoPadrao || 'EF-900';
  const mensagem = err.codigo ? err.message : (ERROS_TELA[codigoPadrao] || err.message || 'Erro inesperado.');
  const dica = dicaServidor && !codigo.startsWith('EF-5') ? 'Detalhes no console do servidor.' : '';
  return { codigo, mensagem, detalhe: err.detalhe || null, dica };
}

// texto para mostrar na tela: "Erro EF-xxx: mensagem (detalhe)"
function textoErro(err, codigoPadrao, opcoes) {
  const e = dadosErro(err, codigoPadrao, opcoes);
  return `Erro ${e.codigo}: ${e.mensagem}${e.detalhe ? ` (${e.detalhe})` : ''}${e.dica ? ` — ${e.dica}` : ''}`;
}

// Funções comuns a todas as páginas (formatação, status, seleção de turmas).
// Carregar antes do script da página: erros.js > progresso.js > comum.js > <página>.js

function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR');
}

function simplificarCurso(curso) {
  return String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// nome padrão de uma turma em todas as telas: "324862 - Light"
function rotuloTurma(t) {
  return `${t.codigo} - ${simplificarCurso(t.curso)}`;
}

// mensagem de status padrão (#status):
//   info(texto)   - andamento/conclusão
//   aviso(texto)  - orientação ao usuário (ex.: "Selecione ao menos uma turma."), sem código
//   erro(err, codigoPadrao, opcoes) - erro do sistema, sempre com código EF-xxx
//   limpar()
function criarStatus(el) {
  function definir(texto, tipo) {
    el.textContent = texto || '';
    el.className = texto ? `status ${tipo}` : 'status';
  }
  return {
    info: (texto) => definir(texto, 'info'),
    aviso: (texto) => definir(texto, 'aviso'),
    erro: (err, codigoPadrao, opcoes) => definir(textoErro(err, codigoPadrao, opcoes), 'erro'),
    limpar: () => definir('', ''),
  };
}

// liga o checkbox "marcar todas" da tabela de lista e devolve as funções de seleção.
// exigir(): códigos selecionados, ou null (mostrando o aviso padrão) se nenhum
function criarSelecaoTurmas(marcarTodasCheckbox, status) {
  marcarTodasCheckbox.addEventListener('change', () => {
    document.querySelectorAll('.turma-check').forEach((c) => (c.checked = marcarTodasCheckbox.checked));
  });
  const selecionados = () => Array.from(document.querySelectorAll('.turma-check:checked')).map((c) => c.value);
  return {
    selecionados,
    exigir: () => {
      const codigos = selecionados();
      if (!codigos.length) status.aviso('Selecione ao menos uma turma.');
      return codigos.length ? codigos : null;
    },
    resetar: () => { marcarTodasCheckbox.checked = false; },
  };
}

// bloco padrão de uma turma no resultado: cabeçalho (nome + professor), linha de meta e conteúdo
function blocoTurmaHtml(turma, meta, conteudoHtml) {
  return `
    <section class="bloco-turma">
      <div class="cabecalho">
        <h2>${escapeHtml(rotuloTurma(turma))} — ${escapeHtml(turma.professor)}</h2>
        <div class="meta">${meta}</div>
      </div>
      ${conteudoHtml}
    </section>`;
}

// a data mais recente de uma lista de datas ISO (ou null)
function dataMaisRecente(datas) {
  const validas = datas.filter(Boolean).sort();
  return validas.length ? validas[validas.length - 1] : null;
}

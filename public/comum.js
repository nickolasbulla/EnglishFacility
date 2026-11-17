// Base comum de todas as páginas: estrutura (menu lateral), ícones, notificações,
// painel lateral "Ver" e funções de formatação.
// Ordem de carga: erros.js > progresso.js > comum.js > pagina.js > <página>.js

// ---------- menu (adicionar uma página = adicionar uma linha aqui) ----------
const PAGINAS = [
  { id: 'chamada', href: 'chamada.html', titulo: 'Chamada', sub: 'Planilhas de presença', icone: 'chamada' },
  { id: 'turmas', href: 'turmas.html', titulo: 'Turmas', sub: 'Alunos e nascimento', icone: 'turmas' },
  { id: 'tarefas', href: 'tarefas.html', titulo: 'Tarefas', sub: 'Homework por lição', icone: 'tarefas' },
];

// ---------- ícones (SVG embutido, sem dependências externas) ----------
const ICONES = {
  turmas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  tarefas: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  chamada: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
  atualizar: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  ver: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  buscar: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  fechar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  sucesso: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
  aviso: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  erro: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  banco: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  carregando: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  arquivo: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
};

function icone(nome, classe = '') {
  return `<svg class="icone ${classe}" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome] || ''}</svg>`;
}

// ---------- formatação ----------
function formatarData(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

// "há 5 min", "há 3 h", "ontem", "há 4 dias"
function tempoRelativo(iso) {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'agora há pouco';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

// recente (< 24 h), antigo (< 7 dias), velho (mais que isso ou nunca)
function frescor(iso) {
  if (!iso) return 'velho';
  const h = (Date.now() - new Date(iso).getTime()) / 3600000;
  if (h < 24) return 'recente';
  if (h < 24 * 7) return 'antigo';
  return 'velho';
}

function simplificarCurso(curso) {
  return String(curso ?? '').replace(/\(\s*um ano\s*\)/i, '').trim();
}

// chave do curso para cor do selo: "Vip Lab" -> "vip-lab"
function cursoChave(curso) {
  return simplificarCurso(curso).toLowerCase().replace(/\s+/g, '-');
}

function seloCurso(curso) {
  return `<span class="selo selo-curso" data-curso="${escapeHtml(cursoChave(curso))}">${escapeHtml(simplificarCurso(curso))}</span>`;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// para busca sem acento/maiúscula
function normalizar(str) {
  return String(str ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// nome padrão de uma turma em textos: "324862 - Light"
function rotuloTurma(t) {
  return `${t.codigo} - ${simplificarCurso(t.curso)}`;
}

function dataMaisRecente(datas) {
  const validas = datas.filter(Boolean).sort();
  return validas.length ? validas[validas.length - 1] : null;
}

function plural(n, singular, pluralTexto) {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

// ---------- estrutura da página (menu lateral + área de conteúdo) ----------
function montarEstrutura(paginaAtiva) {
  const links = PAGINAS.map((p) => `
    <a href="${p.href}" class="${p.id === paginaAtiva ? 'ativo' : ''}" ${p.id === paginaAtiva ? 'aria-current="page"' : ''}>
      ${icone(p.icone)}<span>${escapeHtml(p.titulo)}<small>${escapeHtml(p.sub)}</small></span>
    </a>`).join('');

  document.body.innerHTML = `
    <div class="app">
      <aside class="lateral">
        <a class="marca" href="${PAGINAS[0].href}">
          <span class="logo">EF</span>
          <span><strong>EnglishFacility</strong><small>Relatórios do Athus</small></span>
        </a>
        <div class="secao">Relatórios</div>
        <nav aria-label="Páginas">${links}</nav>
        <div class="rodape">Dados lidos do Athus.<br>Códigos de erro: ERROS.md</div>
      </aside>
      <div class="conteudo"><main class="pagina" id="pagina"></main></div>
    </div>
    <div class="notificacoes" id="notificacoes" aria-live="polite"></div>
    <div class="painel-fundo" id="painelFundo"></div>
    <aside class="painel" id="painel" role="dialog" aria-modal="true" aria-labelledby="painelTitulo" aria-hidden="true">
      <div class="painel-topo">
        <div><h2 id="painelTitulo"></h2><p id="painelSub"></p></div>
        <button class="btn btn-fantasma btn-icone" id="painelFechar" title="Fechar (Esc)">${icone('fechar')}</button>
      </div>
      <div class="painel-corpo" id="painelCorpo"></div>
    </aside>`;

  const titulo = PAGINAS.find((p) => p.id === paginaAtiva);
  if (titulo) document.title = `${titulo.titulo} — EnglishFacility`;
  return document.getElementById('pagina');
}

// ---------- notificações ----------
// info/sucesso somem sozinhas; aviso fica mais tempo; erro fica até fechar (sempre com código EF)
function criarNotificacoes() {
  const area = document.getElementById('notificacoes');
  const TEMPO = { info: 4000, sucesso: 5000, aviso: 9000 };

  function mostrar(tipo, tituloHtml, detalheHtml) {
    const n = document.createElement('div');
    n.className = `notificacao ${tipo}`;
    n.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
    n.innerHTML = `
      <span class="icone-n">${icone(tipo === 'erro' ? 'erro' : tipo)}</span>
      <div class="texto-n"><strong>${tituloHtml}</strong>${detalheHtml ? `<div class="detalhe">${detalheHtml}</div>` : ''}</div>
      <button class="btn btn-fantasma btn-icone" title="Fechar">${icone('fechar')}</button>`;
    const fechar = () => n.remove();
    n.querySelector('button').addEventListener('click', fechar);
    area.appendChild(n);
    if (TEMPO[tipo]) setTimeout(fechar, TEMPO[tipo]);
    return fechar;
  }

  return {
    info: (texto, detalhe) => mostrar('info', escapeHtml(texto), detalhe && escapeHtml(detalhe)),
    sucesso: (texto, detalhe) => mostrar('sucesso', escapeHtml(texto), detalhe && escapeHtml(detalhe)),
    aviso: (texto, detalhe) => mostrar('aviso', escapeHtml(texto), detalhe && escapeHtml(detalhe)),
    erro: (err, codigoPadrao, opcoes) => {
      const e = dadosErro(err, codigoPadrao, opcoes);
      const detalhe = [e.detalhe, e.dica].filter(Boolean).map(escapeHtml).join(' · ');
      return mostrar('erro', `<span class="codigo-erro">${escapeHtml(e.codigo)}</span>${escapeHtml(e.mensagem)}`, detalhe);
    },
  };
}

// ---------- painel lateral ("Ver") ----------
function criarPainel() {
  const painel = document.getElementById('painel');
  const fundo = document.getElementById('painelFundo');
  const titulo = document.getElementById('painelTitulo');
  const sub = document.getElementById('painelSub');
  const corpo = document.getElementById('painelCorpo');

  function fechar() {
    painel.classList.remove('aberto'); fundo.classList.remove('aberto');
    painel.setAttribute('aria-hidden', 'true');
  }
  document.getElementById('painelFechar').addEventListener('click', fechar);
  fundo.addEventListener('click', fechar);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fechar(); });

  return {
    abrir(tituloTexto, subTexto) {
      titulo.textContent = tituloTexto; sub.textContent = subTexto || '';
      corpo.innerHTML = `<div class="carregando">${icone('carregando', 'girando')} Carregando...</div>`;
      painel.classList.add('aberto'); fundo.classList.add('aberto');
      painel.setAttribute('aria-hidden', 'false');
      corpo.scrollTop = 0;
    },
    conteudo(html) { corpo.innerHTML = html; },
    subtitulo(texto) { sub.textContent = texto; },
    fechar,
  };
}

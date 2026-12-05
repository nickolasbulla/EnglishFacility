// Motor único das páginas de turmas. Toda página do sistema é uma chamada a
// criarPaginaDeTurmas(config) — a estrutura, o visual e o comportamento (busca,
// seleção, sincronização, detalhe expandido na linha, downloads, mensagens) vêm daqui, iguais para todas.
//
// config:
//   id, titulo
//   carregar()            -> Promise<{ turmas, lastSync, syncInProgress }>
//   colunas               [{ titulo, classe?, html(turma) }]  (a coluna "Turma" é sempre a primeira)
//   linhaClasse(turma)?   classe extra da linha
//   kpis?(turmas)         [{ rotulo, valor, detalhe?, tom? ('alerta'|'erro'|'sucesso') }] — sem kpis, a faixa some
//   avisos(turmas)?       [texto] — alertas persistentes no topo da lista
//   sync: { statusUrl, botoes: [{ id, rotulo, selecionadas? }], iniciar(codigos|null) -> { url, opcoes? },
//           resumo(resposta) -> { tipo: 'sucesso'|'aviso', texto, detalhe? } }
//   ver:  { carregar([codigo]) -> Promise<[item]>, bloco(item) -> { meta: [[rotulo, valor]], conteudo }, topo? }
//         aoMudar?(evento, { recarregar, notificar }) — 'change' de um campo dentro do detalhe
//         (clicar na linha expande o detalhe dela logo abaixo; clicar de novo recolhe.
//          várias turmas = selecionar e baixar)
//   baixar: { formato: 'PDF'|'XLSX', url(codigos|null) }
//   mudarLivro?: true     barra "Livro [lista] [Mudar livro]" no detalhe da turma: troca o livro no Athus
//                         e lança a aula 1A de hoje no Diário de aula (pede confirmação antes)
//   mudarProfessor?: true barra "Professor [lista] [Mudar professor]" no detalhe da turma: troca o
//                         professor no cadastro da turma no Athus (pede confirmação antes)
//   vazio: texto quando não há turmas salvas

function criarPaginaDeTurmas(cfg) {
  const raiz = montarEstrutura(cfg.id);
  const notificar = criarNotificacoes();

  let turmas = [];
  let lastSync = null;
  const selecionadas = new Set();
  const filtro = { texto: '' };
  let aberta = null;                 // código da turma expandida (só uma por vez)
  const detalhes = new Map();        // código -> html do detalhe já carregado (limpo a cada recarga)
  let livros = null;                 // { livros: { Kids: [...], Regular: [...] }, licao } — para "Mudar livro"
  let professores = null;            // [nome] — para "Mudar professor"
  const totalColunas = cfg.colunas.length + 3; // seleção + turma + colunas + baixar

  // ---------- estrutura ----------
  const botoesSyncHtml = cfg.sync.botoes.map((b) => `
    <button class="btn btn-primario" id="${b.id}Btn" data-selecionadas="${b.selecionadas ? '1' : ''}">
      ${icone('atualizar')}<span>${escapeHtml(b.rotulo)}</span>
    </button>`).join('');

  raiz.innerHTML = `
    <header class="cabecalho-pagina">
      <h1>${escapeHtml(cfg.titulo)}</h1>
    </header>

    <section class="cartao cartao-sync" aria-label="Sincronização com o Athus">
      <div class="icone-grande">${icone('banco')}</div>
      <div class="info">
        <strong>Dados do Athus</strong>
        <div class="quando"><span class="ponto" id="pontoFrescor"></span><span id="ultimaAtualizacao">carregando...</span></div>
      </div>
      <div class="botoes">${botoesSyncHtml}</div>
      <div id="progresso" hidden></div>
    </section>

    <section class="kpis" id="kpis" aria-label="Indicadores"></section>

    <section class="cartao cartao-lista" aria-label="Turmas">
      <div class="barra-ferramentas">
        <div class="busca">
          ${icone('buscar')}
          <input id="busca" type="search" placeholder="Buscar por turma, aluno, professor, livro..." aria-label="Buscar turmas ou alunos" autocomplete="off" />
          <button class="btn btn-fantasma btn-icone limpar" id="limparBusca" title="Limpar busca" hidden>${icone('fechar')}</button>
        </div>
        <div class="acoes-lista">
          <div class="grupo-acoes" role="group" aria-label="Baixar ${escapeHtml(cfg.baixar.formato)}">
            <span class="rotulo-grupo">${icone('baixar')}Baixar ${escapeHtml(cfg.baixar.formato)}</span>
            <button class="btn" id="baixarSelecionadasBtn">Selecionadas</button>
            <button class="btn" id="baixarTodasBtn">Todas <span class="contador" id="contBaixar"></span></button>
          </div>
        </div>
      </div>
      <div class="alerta-pagina" id="alertaPagina"></div>
      <div class="tabela-envelope">
        <table class="tabela" id="listaTurmas">
          <thead><tr>
            <th class="col-check"><input type="checkbox" id="marcarTodas" title="Marcar/desmarcar as turmas exibidas" aria-label="Marcar todas" /></th>
            <th>Turma</th>
            ${cfg.colunas.map((c) => `<th class="${c.classe || ''}">${escapeHtml(c.titulo)}</th>`).join('')}
            <th class="col-acao"><span class="sr-only">Baixar</span></th>
          </tr></thead>
          <tbody id="corpoLista">${linhasEsqueleto()}</tbody>
        </table>
      </div>
      <div class="rodape-lista" id="rodapeLista">
        <span id="rodapeTexto"></span>
        <div class="selecao-info" id="selecaoInfo" aria-live="polite">
          <span id="selecaoTexto"></span>
          <button class="btn btn-fantasma" id="limparSelecao">Limpar seleção</button>
        </div>
      </div>
    </section>`;

  const $ = (id) => document.getElementById(id);
  const corpo = $('corpoLista');
  const marcarTodas = $('marcarTodas');
  const busca = $('busca');
  const barraProgresso = criarBarraProgresso($('progresso'));
  const botoesSync = cfg.sync.botoes.map((b) => $(`${b.id}Btn`));

  function linhasEsqueleto() {
    return Array.from({ length: 6 }, () => `<tr>${'<td><span class="esqueleto" style="width:70%"></span></td>'.repeat(totalColunas)}</tr>`).join('');
  }

  // ---------- filtro e seleção ----------
  // busca: a turma aparece se o texto bate com os dados dela (código, curso, professor, livro)
  // OU com o nome de algum aluno. Aluno: cada palavra digitada tem que ser o começo de uma palavra
  // do nome, em qualquer ordem ("maria" -> todas as Marias; "maria valentina" -> só quem tem as duas)
  let encontrados = new Map(); // código da turma -> nomes dos alunos que bateram com a busca

  const nomesAlunos = (t) => (t.alunos || []).map((a) => (typeof a === 'string' ? a : a.aluno));
  const palavrasDaBusca = () => normalizar(filtro.texto.trim()).split(/\s+/).filter(Boolean);
  function alunoBate(nome, palavras) {
    const doNome = normalizar(nome).split(/[\s-]+/);
    return palavras.every((p) => doNome.some((w) => w.startsWith(p)));
  }

  function visiveis() {
    const termo = normalizar(filtro.texto.trim());
    encontrados = new Map();
    if (!termo) return turmas;
    const palavras = palavrasDaBusca();
    return turmas.filter((t) => {
      const alunos = nomesAlunos(t).filter((n) => alunoBate(n, palavras));
      if (alunos.length) encontrados.set(String(t.codigo), alunos);
      const campos = [t.codigo, simplificarCurso(t.curso), t.professor, t.livro];
      return alunos.length > 0 || campos.some((c) => normalizar(c).includes(termo));
    });
  }

  // nome do aluno com o trecho buscado destacado
  function destacarAluno(nome, palavras) {
    return nome.split(/(\s+)/).map((w) => {
      const n = normalizar(w);
      const p = palavras.filter((x) => n.startsWith(x)).sort((a, b) => b.length - a.length)[0];
      return p ? `<mark>${escapeHtml(w.slice(0, p.length))}</mark>${escapeHtml(w.slice(p.length))}` : escapeHtml(w);
    }).join('');
  }
  const filtroAtivo = () => !!filtro.texto.trim();
  const codigosSelecionados = () => turmas.filter((t) => selecionadas.has(String(t.codigo))).map((t) => String(t.codigo));
  // "Todas" = todas as turmas exibidas (respeita busca/filtro); null = todas, sem filtro
  const codigosTodas = () => (filtroAtivo() ? visiveis().map((t) => String(t.codigo)) : null);

  function exigirSelecao() {
    const c = codigosSelecionados();
    if (!c.length) notificar.aviso('Selecione ao menos uma turma.', 'Marque as turmas na lista ou use "Todas".');
    return c.length ? c : null;
  }

  // ---------- renderização ----------
  function celulaTurma(t) {
    const alunos = encontrados.get(String(t.codigo));
    const achados = alunos
      ? `<div class="alunos-encontrados">${icone('turmas')}<span>${alunos.map((n) => destacarAluno(n, palavrasDaBusca())).join(', ')}</span></div>`
      : '';
    return `<div class="turma-cel">${icone('seta', 'seta-expandir')}<span class="codigo">${escapeHtml(t.codigo)}</span>${seloCurso(t.curso)}</div>${achados}`;
  }

  function renderLista() {
    const lista = visiveis();
    if (!turmas.length) {
      corpo.innerHTML = `<tr><td colspan="${totalColunas}" class="vazia">${escapeHtml(cfg.vazio)}</td></tr>`;
    } else if (!lista.length) {
      corpo.innerHTML = `<tr><td colspan="${totalColunas}" class="vazia">Nenhuma turma encontrada para a busca.<br><button class="btn btn-fantasma" data-limpar-busca>Limpar busca</button></td></tr>`;
    } else {
      corpo.innerHTML = lista.map((t) => {
        const cod = String(t.codigo);
        const sel = selecionadas.has(cod);
        const exp = aberta === cod;
        return `<tr class="clicavel ${sel ? 'selecionada' : ''} ${exp ? 'expandida' : ''} ${cfg.linhaClasse ? cfg.linhaClasse(t) : ''}" data-codigo="${escapeHtml(cod)}" aria-expanded="${exp}" title="${exp ? 'Clique para recolher' : 'Clique para ver'} a turma ${escapeHtml(cod)}">
          <td class="col-check" title="Selecionar"><input type="checkbox" class="turma-check" value="${escapeHtml(cod)}" ${sel ? 'checked' : ''} aria-label="Selecionar turma ${escapeHtml(cod)}" /></td>
          <td>${celulaTurma(t)}</td>
          ${cfg.colunas.map((c) => `<td class="${c.classe || ''}">${c.html(t)}</td>`).join('')}
          <td class="col-acao"><button class="btn btn-fantasma btn-icone" data-baixar title="Baixar ${escapeHtml(cfg.baixar.formato)} da turma ${escapeHtml(cod)} (dados já salvos, sem atualizar)" aria-label="Baixar ${escapeHtml(cfg.baixar.formato)} da turma ${escapeHtml(cod)}">${icone('baixar')}</button></td>
        </tr>${exp ? linhaDetalhe(cod) : ''}`;
      }).join('');
    }
    renderSelecao(lista);
  }

  function renderSelecao(lista = visiveis()) {
    const nSel = codigosSelecionados().length;
    const visiveisSel = lista.filter((t) => selecionadas.has(String(t.codigo))).length;
    marcarTodas.checked = lista.length > 0 && visiveisSel === lista.length;
    marcarTodas.indeterminate = visiveisSel > 0 && visiveisSel < lista.length;
    $('selecaoInfo').classList.toggle('visivel', nSel > 0);
    $('rodapeLista').classList.toggle('com-selecao', nSel > 0);
    const ocultas = nSel - visiveisSel;
    $('selecaoTexto').textContent = `${plural(nSel, 'turma selecionada', 'turmas selecionadas')}${ocultas > 0 ? ` (${ocultas} fora do filtro atual)` : ''}`;
    $('contBaixar').textContent = `(${lista.length})`;
    const nAlunos = [...encontrados.values()].reduce((s, a) => s + a.length, 0);
    $('rodapeTexto').textContent = turmas.length
      ? (filtroAtivo()
        ? `Mostrando ${lista.length} de ${plural(turmas.length, 'turma', 'turmas')}${nAlunos ? ` · ${plural(nAlunos, 'aluno encontrado', 'alunos encontrados')}` : ''}`
        : plural(turmas.length, 'turma', 'turmas'))
      : '';
  }

  function renderKpis() {
    const kpis = cfg.kpis ? cfg.kpis(turmas) : [];
    $('kpis').hidden = !kpis.length;
    $('kpis').innerHTML = kpis.map((k) => `
      <div class="cartao kpi ${k.tom || ''}">
        <span class="rotulo">${escapeHtml(k.rotulo)}</span>
        <span class="valor num">${escapeHtml(k.valor)}</span>
        ${k.detalhe ? `<span class="detalhe">${escapeHtml(k.detalhe)}</span>` : ''}
      </div>`).join('');
  }

  function renderAvisos() {
    const avisos = cfg.avisos ? cfg.avisos(turmas) : [];
    $('alertaPagina').innerHTML = avisos.length
      ? `${icone('aviso')}<div>${avisos.map((a) => `<div>${escapeHtml(a)}</div>`).join('')}</div>`
      : '';
  }

  function renderUltimaAtualizacao() {
    $('ultimaAtualizacao').textContent = lastSync
      ? `Atualizado ${tempoRelativo(lastSync)} · ${formatarData(lastSync)}`
      : 'Nunca sincronizado — clique em atualizar';
    $('ultimaAtualizacao').title = lastSync ? new Date(lastSync).toLocaleString('pt-BR') : '';
    $('pontoFrescor').className = `ponto ${frescor(lastSync)}`;
  }
  setInterval(renderUltimaAtualizacao, 60000);

  // ---------- dados ----------
  async function carregar() {
    const dados = await cfg.carregar();
    turmas = dados.turmas;
    lastSync = dados.lastSync;
    detalhes.clear();
    professores = null; // a sincronização pode ter trazido professores novos do Athus
    const existentes = new Set(turmas.map((t) => String(t.codigo)));
    for (const c of [...selecionadas]) if (!existentes.has(c)) selecionadas.delete(c);
    renderUltimaAtualizacao();
    renderKpis();
    renderAvisos();
    renderLista();
    if (aberta) carregarDetalhe(aberta);
    return dados.syncInProgress;
  }

  // ---------- detalhe expandido na própria linha ----------
  function linhaDetalhe(cod) {
    const html = detalhes.get(cod) || `<div class="carregando">${icone('carregando', 'girando')} Carregando...</div>`;
    return `<tr class="linha-detalhe" data-detalhe="${escapeHtml(cod)}"><td colspan="${totalColunas}"><div class="detalhe-envelope">${html}</div></td></tr>`;
  }

  function detalheHtml(itens) {
    const blocos = itens.map((item) => {
      const b = cfg.ver.bloco(item);
      // o professor só vai no cabeçalho se não houver a barra de troca (que já mostra o nome);
      // sem professor e sem meta, o cabeçalho some
      const prof = cfg.mudarProfessor ? '' : `<span class="suave">${escapeHtml(item.professor || '')}</span>`;
      const cabecalho = prof || b.meta.length ? `
          <div class="cabecalho">
            ${prof}
            <div class="meta">${b.meta.map(([r, v]) => `<span>${escapeHtml(r)}: <b>${escapeHtml(v)}</b></span>`).join('')}</div>
          </div>` : '';
      return `
        <section class="cartao bloco-turma">${cabecalho}
          ${cfg.mudarProfessor && professores ? barraProfessorHtml(item) : ''}
          ${cfg.mudarLivro && livros ? barraLivroHtml(item) : ''}
          <div class="bloco-conteudo">${b.conteudo}</div>
        </section>`;
    }).join('');
    return (cfg.ver.topo || '') + (blocos || '<p class="suave">Turma não encontrada. Atualize a página.</p>');
  }

  // abre/fecha o detalhe de uma turma, mantendo a linha clicada parada na tela
  async function ver(cod) {
    const linhaAntes = corpo.querySelector(`tr[data-codigo="${CSS.escape(cod)}"]`);
    const topoAntes = linhaAntes ? linhaAntes.getBoundingClientRect().top : null;
    aberta = aberta === cod ? null : cod;
    renderLista();
    const linhaDepois = corpo.querySelector(`tr[data-codigo="${CSS.escape(cod)}"]`);
    if (linhaDepois && topoAntes !== null) window.scrollBy(0, linhaDepois.getBoundingClientRect().top - topoAntes);
    if (aberta !== cod || detalhes.has(cod)) return;
    await carregarDetalhe(cod);
  }

  async function carregarDetalhe(cod) {
    try {
      if (cfg.mudarLivro && !livros) livros = await fetchApi('/api/livros', undefined, 'EF-503');
      if (cfg.mudarProfessor && !professores) professores = (await fetchApi('/api/professores', undefined, 'EF-503')).professores;
      const html = detalheHtml(await cfg.ver.carregar([cod]));
      detalhes.set(cod, html);
    } catch (err) {
      if (aberta === cod) aberta = null;
      notificar.erro(err, cfg.ver.codigoErro || 'EF-503');
      console.error(err);
    }
    const celula = corpo.querySelector(`tr[data-detalhe="${CSS.escape(cod)}"] .detalhe-envelope`);
    if (celula && detalhes.has(cod)) celula.innerHTML = detalhes.get(cod);
    else if (celula) renderLista();
  }

  // ---------- mudar livro (grava no Athus) ----------
  const ehKids = (t) => /^kids$/i.test(String(t.curso || '').trim());

  function barraLivroHtml(item) {
    const atual = item.livro || '';
    const proprio = ehKids(item) ? 'Kids' : 'Regular'; // grupo de livros da turma vem primeiro
    const grupos = [proprio, ...Object.keys(livros.livros).filter((g) => g !== proprio)];
    const conhecido = grupos.some((g) => livros.livros[g].includes(atual));
    const opcoes = (conhecido || !atual ? '' : `<option selected>${escapeHtml(atual)}</option>`)
      + grupos.map((g) => `<optgroup label="${escapeHtml(g)}">${livros.livros[g].map((l) => `<option ${l === atual ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</optgroup>`).join('');
    return `
      <div class="mudar-livro" data-turma="${escapeHtml(item.codigo)}" data-atual="${escapeHtml(atual)}">
        <div class="mudar-livro-form">
          ${icone('livro')}<span class="rotulo">Livro</span>
          <select data-livro-novo aria-label="Livro da turma ${escapeHtml(item.codigo)}">${opcoes}</select>
          <button class="btn btn-primario" data-mudar-livro disabled>Mudar livro</button>
        </div>
      </div>`;
  }

  function pedirConfirmacaoLivro(barra) {
    const cod = barra.dataset.turma;
    const atual = barra.dataset.atual || 'sem livro';
    const novo = barra.querySelector('[data-livro-novo]').value;
    barra.dataset.novo = novo;
    barra.dataset.formulario = barra.innerHTML;
    const hoje = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    barra.innerHTML = `
      <div class="mudar-livro-confirmar">
        ${icone('aviso')}
        <div class="texto">Mudar a turma <b>${escapeHtml(cod)}</b> de <b>${escapeHtml(atual)}</b> para <b>${escapeHtml(novo)}</b>
          e lançar a aula <b>${escapeHtml(livros.licao)}</b> hoje (${hoje}) com todos os alunos presentes? <span class="suave">Isso grava no Athus.</span></div>
        <button class="btn btn-primario" data-confirmar-livro>Confirmar</button>
        <button class="btn" data-cancelar-livro>Cancelar</button>
      </div>`;
  }

  async function executarTrocaDeLivro(barra) {
    const cod = barra.dataset.turma;
    const novo = barra.dataset.novo;
    barra.innerHTML = `<div class="mudar-livro-andamento">${icone('carregando', 'girando')}<span data-etapa>Entrando no Athus...</span><span class="suave">Não feche a página.</span></div>`;
    const acompanhar = setInterval(async () => {
      try {
        const s = await fetchApi('/api/livros', undefined, 'EF-507');
        const el = barra.querySelector('[data-etapa]');
        if (el && s.emAndamento && s.emAndamento.etapa) el.textContent = `Passo ${s.emAndamento.etapa} de 2: ${s.emAndamento.texto}...`;
      } catch { /* é só o texto de andamento */ }
    }, 1500);
    try {
      const r = await fetchApi(`/api/turmas/${encodeURIComponent(cod)}/livro`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ livro: novo }),
      }, 'EF-507');
      notificar.sucesso(`Turma ${cod}: livro trocado para ${r.livro}`,
        `Antes: ${r.livroAnterior || '–'}. Aula ${r.licao} lançada em ${r.data}${r.presentes != null ? ` com ${plural(r.presentes, 'aluno presente', 'alunos presentes')}` : ''}.`);
    } catch (err) {
      notificar.erro(err, 'EF-507');
      console.error(err);
    } finally {
      clearInterval(acompanhar);
      try { await carregar(); } catch (err) { notificar.erro(err, cfg.codigoErroCarregar || 'EF-502'); }
    }
  }

  // "Cancelar" na confirmação: volta o formulário com a escolha que o usuário tinha feito
  // (o innerHTML guardado não traz o valor escolhido no select, só o original)
  function restaurarFormulario(barra, seletorLista, seletorBotao) {
    barra.innerHTML = barra.dataset.formulario;
    const lista = barra.querySelector(seletorLista);
    lista.value = barra.dataset.novo;
    barra.querySelector(seletorBotao).disabled = lista.value === barra.dataset.atual;
  }

  // ---------- mudar professor (grava no Athus) ----------
  // mesma aparência da barra de livro (classe mudar-livro); a classe mudar-professor separa os eventos
  function barraProfessorHtml(item) {
    const atual = String(item.professor || '').trim();
    const lista = professores.includes(atual) || !atual ? professores : [atual, ...professores];
    const opcoes = lista.map((p) => `<option ${p === atual ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('');
    return `
      <div class="mudar-livro mudar-professor" data-turma="${escapeHtml(item.codigo)}" data-atual="${escapeHtml(atual)}">
        <div class="mudar-livro-form">
          ${icone('professor')}<span class="rotulo">Professor</span>
          <select data-professor-novo aria-label="Professor da turma ${escapeHtml(item.codigo)}">${opcoes}</select>
          <button class="btn btn-primario" data-mudar-professor disabled>Mudar professor</button>
        </div>
      </div>`;
  }

  function pedirConfirmacaoProfessor(barra) {
    const cod = barra.dataset.turma;
    const atual = barra.dataset.atual || 'sem professor';
    const novo = barra.querySelector('[data-professor-novo]').value;
    barra.dataset.novo = novo;
    barra.dataset.formulario = barra.innerHTML;
    barra.innerHTML = `
      <div class="mudar-livro-confirmar">
        ${icone('aviso')}
        <div class="texto">Passar a turma <b>${escapeHtml(cod)}</b> de <b>${escapeHtml(atual)}</b> para <b>${escapeHtml(novo)}</b>?
          <span class="suave">Isso grava no Athus.</span></div>
        <button class="btn btn-primario" data-confirmar-professor>Confirmar</button>
        <button class="btn" data-cancelar-professor>Cancelar</button>
      </div>`;
  }

  async function executarTrocaDeProfessor(barra) {
    const cod = barra.dataset.turma;
    const novo = barra.dataset.novo;
    barra.innerHTML = `<div class="mudar-livro-andamento">${icone('carregando', 'girando')}<span data-etapa>Entrando no Athus...</span><span class="suave">Não feche a página.</span></div>`;
    const acompanhar = setInterval(async () => {
      try {
        const s = await fetchApi('/api/professores', undefined, 'EF-508');
        const el = barra.querySelector('[data-etapa]');
        if (el && s.emAndamento && s.emAndamento.etapa) el.textContent = `Passo ${s.emAndamento.etapa} de 3: ${s.emAndamento.texto}...`;
      } catch { /* é só o texto de andamento */ }
    }, 1500);
    try {
      const r = await fetchApi(`/api/turmas/${encodeURIComponent(cod)}/professor`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ professor: novo }),
      }, 'EF-508');
      notificar.sucesso(`Turma ${cod}: professor trocado para ${r.professor}`, `Antes: ${r.professorAnterior || '–'}.`);
    } catch (err) {
      notificar.erro(err, 'EF-508');
      console.error(err);
    } finally {
      clearInterval(acompanhar);
      try { await carregar(); } catch (err) { notificar.erro(err, cfg.codigoErroCarregar || 'EF-502'); }
    }
  }

  // ---------- baixar ----------
  function baixar(codigos) {
    const qtd = codigos ? codigos.length : turmas.length;
    const alvo = qtd === 1 && codigos ? `da turma ${codigos[0]}` : `de ${plural(qtd, 'turma', 'turmas')}`;
    notificar.info(`Gerando ${cfg.baixar.formato} ${alvo}...`, 'O download começa em instantes.');
    window.location.href = cfg.baixar.url(codigos);
  }

  // ---------- sincronização ----------
  const travarSync = (sim) => botoesSync.forEach((b) => (b.disabled = sim));

  async function acompanharSyncEmAndamento() {
    travarSync(true);
    notificar.info('Já existe uma sincronização em andamento', 'Acompanhando o progresso.');
    try {
      await barraProgresso.aguardarEmAndamento(cfg.sync.statusUrl);
      notificar.sucesso('Sincronização concluída');
      await carregar();
    } finally {
      travarSync(false);
    }
  }

  async function sincronizar(codigos) {
    travarSync(true);
    const pararProgresso = barraProgresso.acompanhar(cfg.sync.statusUrl);
    let emAndamento = false;
    try {
      const { url, opcoes } = cfg.sync.iniciar(codigos);
      const data = await iniciarSync(url, opcoes);
      if (data.emAndamento) {
        emAndamento = true;
      } else {
        const r = cfg.sync.resumo(data);
        notificar[r.tipo](r.texto, r.detalhe);
        await carregar();
      }
    } catch (err) {
      notificar.erro(err, 'EF-900', { dicaServidor: true });
      console.error(err);
    } finally {
      pararProgresso();
      travarSync(false);
    }
    if (emAndamento) await acompanharSyncEmAndamento();
  }

  // ---------- eventos ----------
  cfg.sync.botoes.forEach((b) => $(`${b.id}Btn`).addEventListener('click', () => {
    if (!b.selecionadas) return sincronizar(null);
    const c = exigirSelecao();
    if (c) sincronizar(c);
  }));
  $('baixarSelecionadasBtn').addEventListener('click', () => { const c = exigirSelecao(); if (c) baixar(c); });
  $('baixarTodasBtn').addEventListener('click', () => baixar(codigosTodas()));

  busca.addEventListener('input', () => {
    filtro.texto = busca.value;
    $('limparBusca').hidden = !busca.value;
    renderLista();
  });
  $('limparBusca').addEventListener('click', () => { busca.value = ''; filtro.texto = ''; $('limparBusca').hidden = true; renderLista(); busca.focus(); });
  $('limparSelecao').addEventListener('click', () => { selecionadas.clear(); renderLista(); });

  marcarTodas.addEventListener('change', () => {
    for (const t of visiveis()) {
      if (marcarTodas.checked) selecionadas.add(String(t.codigo)); else selecionadas.delete(String(t.codigo));
    }
    renderLista();
  });

  // barras "Mudar professor" e "Mudar livro" (dentro do detalhe da turma)
  corpo.addEventListener('change', (e) => {
    if (cfg.ver.aoMudar && e.target.closest('tr[data-detalhe]')) {
      cfg.ver.aoMudar(e, { recarregar: () => carregar().catch((err) => notificar.erro(err, 'EF-502')), notificar });
    }
    const selProf = e.target.closest('[data-professor-novo]');
    if (selProf) {
      const barra = selProf.closest('.mudar-professor');
      barra.querySelector('[data-mudar-professor]').disabled = selProf.value === barra.dataset.atual;
      return;
    }
    const sel = e.target.closest('[data-livro-novo]');
    if (!sel) return;
    const barra = sel.closest('.mudar-livro');
    barra.querySelector('[data-mudar-livro]').disabled = sel.value === barra.dataset.atual;
  });

  corpo.addEventListener('click', (e) => {
    const barraProf = e.target.closest('.mudar-professor');
    if (barraProf) {
      if (e.target.closest('[data-mudar-professor]')) pedirConfirmacaoProfessor(barraProf);
      else if (e.target.closest('[data-cancelar-professor]')) restaurarFormulario(barraProf, '[data-professor-novo]', '[data-mudar-professor]');
      else if (e.target.closest('[data-confirmar-professor]')) executarTrocaDeProfessor(barraProf);
      return;
    }
    const barra = e.target.closest('.mudar-livro');
    if (barra) {
      if (e.target.closest('[data-mudar-livro]')) pedirConfirmacaoLivro(barra);
      else if (e.target.closest('[data-cancelar-livro]')) restaurarFormulario(barra, '[data-livro-novo]', '[data-mudar-livro]');
      else if (e.target.closest('[data-confirmar-livro]')) executarTrocaDeLivro(barra);
      return;
    }
    if (e.target.closest('[data-limpar-busca]')) {
      filtro.texto = ''; busca.value = ''; $('limparBusca').hidden = true;
      renderLista();
      return;
    }
    const linha = e.target.closest('tr[data-codigo]');
    if (!linha) return;
    const cod = linha.dataset.codigo;
    // botão de baixar da linha: baixa só esta turma com os dados salvos (não sincroniza)
    if (e.target.closest('[data-baixar]')) { baixar([cod]); return; }
    // caixa de seleção (e a célula em volta dela) seleciona; qualquer outro ponto da linha abre a turma
    if (e.target.closest('td.col-check')) {
      const marcado = e.target.matches('input.turma-check') ? e.target.checked : !selecionadas.has(cod);
      if (marcado) selecionadas.add(cod); else selecionadas.delete(cod);
      linha.classList.toggle('selecionada', marcado);
      linha.querySelector('input.turma-check').checked = marcado;
      renderSelecao();
      return;
    }
    ver(cod);
  });

  // ---------- inicialização ----------
  (async () => {
    try {
      const emAndamento = await carregar();
      if (emAndamento) await acompanharSyncEmAndamento();
    } catch (err) {
      corpo.innerHTML = `<tr><td colspan="${totalColunas}" class="vazia">Não foi possível carregar as turmas.</td></tr>`;
      notificar.erro(err, cfg.codigoErroCarregar || 'EF-502');
      console.error(err);
    }
  })();

  return { notificar, recarregar: carregar };
}

// ---------- peças de conteúdo reutilizadas pelas páginas ----------

// tabela simples numerada (alunos)
// cabecalhos: [{ titulo, classe?, html? }] — html: true = os valores dessa coluna já são HTML (não escapa)
function tabelaNumeradaHtml(cabecalhos, linhas, vazio) {
  if (!linhas.length) return `<p class="aviso">${escapeHtml(vazio)}</p>`;
  const celula = (v, c) => `<td class="${c.classe || ''}">${c.html ? v : escapeHtml(v)}</td>`;
  return `
    <table class="tabela">
      <thead><tr><th class="col-n">Nº</th>${cabecalhos.map((c) => `<th class="${c.classe || ''}">${escapeHtml(c.titulo)}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map((cols, i) => `<tr><td class="col-n">${i + 1}</td>${cols.map((v, j) => celula(v, cabecalhos[j])).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

function codigosNaUrl(base, codigos) {
  return codigos ? `${base}${base.includes('?') ? '&' : '?'}codigos=${encodeURIComponent(codigos.join(','))}` : base;
}

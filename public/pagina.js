// Motor único das páginas de turmas. Toda página do sistema é uma chamada a
// criarPaginaDeTurmas(config) — a estrutura, o visual e o comportamento (busca, filtros,
// seleção, sincronização, painel "Ver", downloads, mensagens) vêm daqui, iguais para todas.
//
// config:
//   id, titulo, descricao
//   carregar()            -> Promise<{ turmas, lastSync, syncInProgress }>
//   colunas               [{ titulo, classe?, html(turma) }]  (a coluna "Turma" é sempre a primeira)
//   linhaClasse(turma)?   classe extra da linha
//   kpis(turmas)          [{ rotulo, valor, detalhe?, tom? ('alerta'|'erro'|'sucesso') }]
//   avisos(turmas)?       [texto] — alertas persistentes no topo da lista
//   sync: { statusUrl, botoes: [{ id, rotulo, selecionadas? }], iniciar(codigos|null) -> { url, opcoes? },
//           resumo(resposta) -> { tipo: 'sucesso'|'aviso', texto, detalhe? } }
//   ver:  { carregar(codigos|null) -> Promise<[item]>, bloco(item) -> { meta: [[rotulo, valor]], conteudo }, topo? }
//   baixar: { formato: 'PDF'|'XLSX', url(codigos|null) }
//   vazio: texto quando não há turmas salvas

function criarPaginaDeTurmas(cfg) {
  const raiz = montarEstrutura(cfg.id);
  const notificar = criarNotificacoes();
  const painel = criarPainel();

  let turmas = [];
  let lastSync = null;
  const selecionadas = new Set();
  const filtro = { texto: '', curso: null };
  const totalColunas = cfg.colunas.length + 2;

  // ---------- estrutura ----------
  const botoesSyncHtml = cfg.sync.botoes.map((b) => `
    <button class="btn btn-primario" id="${b.id}Btn" data-selecionadas="${b.selecionadas ? '1' : ''}">
      ${icone('atualizar')}<span>${escapeHtml(b.rotulo)}</span>
    </button>`).join('');

  raiz.innerHTML = `
    <header class="cabecalho-pagina">
      <h1>${escapeHtml(cfg.titulo)}</h1>
      <p>${escapeHtml(cfg.descricao)}</p>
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
          <input id="busca" type="search" placeholder="Buscar por turma, professor, livro..." aria-label="Buscar turmas" autocomplete="off" />
          <button class="btn btn-fantasma btn-icone limpar" id="limparBusca" title="Limpar busca" hidden>${icone('fechar')}</button>
        </div>
        <div class="acoes-lista">
          <div class="grupo-acoes" role="group" aria-label="Ver">
            <span class="rotulo-grupo">${icone('ver')}Ver</span>
            <button class="btn" id="verSelecionadasBtn">Selecionadas</button>
            <button class="btn" id="verTodasBtn">Todas <span class="contador" id="contVer"></span></button>
          </div>
          <div class="grupo-acoes" role="group" aria-label="Baixar ${escapeHtml(cfg.baixar.formato)}">
            <span class="rotulo-grupo">${icone('baixar')}Baixar ${escapeHtml(cfg.baixar.formato)}</span>
            <button class="btn" id="baixarSelecionadasBtn">Selecionadas</button>
            <button class="btn" id="baixarTodasBtn">Todas <span class="contador" id="contBaixar"></span></button>
          </div>
        </div>
      </div>
      <div class="filtros" id="filtros" hidden></div>
      <div class="selecao-info" id="selecaoInfo">
        <span id="selecaoTexto"></span>
        <button class="btn btn-fantasma" id="limparSelecao">Limpar seleção</button>
      </div>
      <div class="alerta-pagina" id="alertaPagina"></div>
      <div class="tabela-envelope">
        <table class="tabela" id="listaTurmas">
          <thead><tr>
            <th class="col-check"><input type="checkbox" id="marcarTodas" title="Marcar/desmarcar as turmas exibidas" aria-label="Marcar todas" /></th>
            <th>Turma</th>
            ${cfg.colunas.map((c) => `<th class="${c.classe || ''}">${escapeHtml(c.titulo)}</th>`).join('')}
          </tr></thead>
          <tbody id="corpoLista">${linhasEsqueleto()}</tbody>
        </table>
      </div>
      <div class="rodape-lista" id="rodapeLista">&nbsp;</div>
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
  function visiveis() {
    const termo = normalizar(filtro.texto.trim());
    return turmas.filter((t) => {
      if (filtro.curso && simplificarCurso(t.curso) !== filtro.curso) return false;
      if (!termo) return true;
      const campos = [t.codigo, simplificarCurso(t.curso), t.professor, t.sala, t.livro];
      return campos.some((c) => normalizar(c).includes(termo));
    });
  }
  const filtroAtivo = () => !!(filtro.texto.trim() || filtro.curso);
  const codigosSelecionados = () => turmas.filter((t) => selecionadas.has(String(t.codigo))).map((t) => String(t.codigo));
  // "Todas" = todas as turmas exibidas (respeita busca/filtro); null = todas, sem filtro
  const codigosTodas = () => (filtroAtivo() ? visiveis().map((t) => String(t.codigo)) : null);

  function exigirSelecao() {
    const c = codigosSelecionados();
    if (!c.length) notificar.aviso('Selecione ao menos uma turma.', 'Marque as turmas na lista ou use "Todas".');
    return c.length ? c : null;
  }

  // ---------- renderização ----------
  function renderFiltros() {
    const contagem = new Map();
    for (const t of turmas) {
      const c = simplificarCurso(t.curso);
      contagem.set(c, (contagem.get(c) || 0) + 1);
    }
    const el = $('filtros');
    el.hidden = contagem.size < 2;
    el.innerHTML = `<span class="rotulo-filtro">Curso</span>`
      + `<button class="chip ${!filtro.curso ? 'ativo' : ''}" data-curso="">Todos <span class="n">${turmas.length}</span></button>`
      + [...contagem].map(([c, n]) => `<button class="chip ${filtro.curso === c ? 'ativo' : ''}" data-curso="${escapeHtml(c)}">${escapeHtml(c)} <span class="n">${n}</span></button>`).join('');
  }

  function celulaTurma(t) {
    return `<div class="turma-cel"><span class="codigo">${escapeHtml(t.codigo)}</span>${seloCurso(t.curso)}</div>`;
  }

  function renderLista() {
    const lista = visiveis();
    if (!turmas.length) {
      corpo.innerHTML = `<tr><td colspan="${totalColunas}" class="vazia">${escapeHtml(cfg.vazio)}</td></tr>`;
    } else if (!lista.length) {
      corpo.innerHTML = `<tr><td colspan="${totalColunas}" class="vazia">Nenhuma turma encontrada para o filtro.<br><button class="btn btn-fantasma" data-limpar-filtros>Limpar filtros</button></td></tr>`;
    } else {
      corpo.innerHTML = lista.map((t) => {
        const cod = String(t.codigo);
        const sel = selecionadas.has(cod);
        return `<tr class="clicavel ${sel ? 'selecionada' : ''} ${cfg.linhaClasse ? cfg.linhaClasse(t) : ''}" data-codigo="${escapeHtml(cod)}" title="Clique para ver a turma ${escapeHtml(cod)}">
          <td class="col-check" title="Selecionar"><input type="checkbox" class="turma-check" value="${escapeHtml(cod)}" ${sel ? 'checked' : ''} aria-label="Selecionar turma ${escapeHtml(cod)}" /></td>
          <td>${celulaTurma(t)}</td>
          ${cfg.colunas.map((c) => `<td class="${c.classe || ''}">${c.html(t)}</td>`).join('')}
        </tr>`;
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
    const ocultas = nSel - visiveisSel;
    $('selecaoTexto').textContent = `${plural(nSel, 'turma selecionada', 'turmas selecionadas')}${ocultas > 0 ? ` (${ocultas} fora do filtro atual)` : ''}`;
    $('contVer').textContent = `(${lista.length})`;
    $('contBaixar').textContent = `(${lista.length})`;
    $('rodapeLista').textContent = turmas.length
      ? (filtroAtivo() ? `Mostrando ${lista.length} de ${plural(turmas.length, 'turma', 'turmas')}` : plural(turmas.length, 'turma', 'turmas'))
      : '';
  }

  function renderKpis() {
    $('kpis').innerHTML = cfg.kpis(turmas).map((k) => `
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
    const existentes = new Set(turmas.map((t) => String(t.codigo)));
    for (const c of [...selecionadas]) if (!existentes.has(c)) selecionadas.delete(c);
    if (filtro.curso && !turmas.some((t) => simplificarCurso(t.curso) === filtro.curso)) filtro.curso = null;
    renderUltimaAtualizacao();
    renderKpis();
    renderAvisos();
    renderFiltros();
    renderLista();
    return dados.syncInProgress;
  }

  // ---------- ver ----------
  async function ver(codigos) {
    const qtd = codigos ? codigos.length : (codigosTodas() || turmas.map((t) => t.codigo)).length;
    const unica = codigos && codigos.length === 1 ? turmas.find((t) => String(t.codigo) === codigos[0]) : null;
    painel.abrir(unica ? `Turma ${rotuloTurma(unica)}` : plural(qtd, 'turma', 'turmas'), cfg.ver.subtitulo || '');
    try {
      const itens = await cfg.ver.carregar(codigos || codigosTodas());
      const blocos = itens.map((item) => {
        const b = cfg.ver.bloco(item);
        return `
          <section class="cartao bloco-turma">
            <div class="cabecalho">
              <h3>${escapeHtml(item.codigo)}</h3>${seloCurso(item.curso)}
              <span class="suave">${escapeHtml(item.professor || '')}</span>
              <div class="meta">${b.meta.map(([r, v]) => `<span>${escapeHtml(r)}: <b>${escapeHtml(v)}</b></span>`).join('')}</div>
            </div>
            ${b.conteudo}
          </section>`;
      }).join('');
      painel.conteudo((cfg.ver.topo || '') + (blocos || '<p class="suave">Nenhuma turma.</p>'));
    } catch (err) {
      painel.fechar();
      notificar.erro(err, cfg.ver.codigoErro || 'EF-503');
      console.error(err);
    }
  }

  // ---------- baixar ----------
  function baixar(codigos) {
    const qtd = codigos ? codigos.length : turmas.length;
    notificar.info(`Gerando ${cfg.baixar.formato} de ${plural(qtd, 'turma', 'turmas')}...`, 'O download começa em instantes.');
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
  $('verSelecionadasBtn').addEventListener('click', () => { const c = exigirSelecao(); if (c) ver(c); });
  $('verTodasBtn').addEventListener('click', () => ver(null));
  $('baixarSelecionadasBtn').addEventListener('click', () => { const c = exigirSelecao(); if (c) baixar(c); });
  $('baixarTodasBtn').addEventListener('click', () => baixar(codigosTodas()));

  busca.addEventListener('input', () => {
    filtro.texto = busca.value;
    $('limparBusca').hidden = !busca.value;
    renderLista();
  });
  $('limparBusca').addEventListener('click', () => { busca.value = ''; filtro.texto = ''; $('limparBusca').hidden = true; renderLista(); busca.focus(); });
  $('filtros').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    filtro.curso = chip.dataset.curso || null;
    renderFiltros();
    renderLista();
  });
  $('limparSelecao').addEventListener('click', () => { selecionadas.clear(); renderLista(); });

  marcarTodas.addEventListener('change', () => {
    for (const t of visiveis()) {
      if (marcarTodas.checked) selecionadas.add(String(t.codigo)); else selecionadas.delete(String(t.codigo));
    }
    renderLista();
  });

  corpo.addEventListener('click', (e) => {
    if (e.target.closest('[data-limpar-filtros]')) {
      filtro.texto = ''; filtro.curso = null; busca.value = ''; $('limparBusca').hidden = true;
      renderFiltros(); renderLista();
      return;
    }
    const linha = e.target.closest('tr[data-codigo]');
    if (!linha) return;
    const cod = linha.dataset.codigo;
    // caixa de seleção (e a célula em volta dela) seleciona; qualquer outro ponto da linha abre a turma
    if (e.target.closest('td.col-check')) {
      const marcado = e.target.matches('input.turma-check') ? e.target.checked : !selecionadas.has(cod);
      if (marcado) selecionadas.add(cod); else selecionadas.delete(cod);
      linha.classList.toggle('selecionada', marcado);
      linha.querySelector('input.turma-check').checked = marcado;
      renderSelecao();
      return;
    }
    ver([cod]);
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
function tabelaNumeradaHtml(cabecalhos, linhas, vazio) {
  if (!linhas.length) return `<p class="aviso">${escapeHtml(vazio)}</p>`;
  return `
    <table class="tabela">
      <thead><tr><th class="col-n">Nº</th>${cabecalhos.map((c) => `<th class="${c.classe || ''}">${escapeHtml(c.titulo)}</th>`).join('')}</tr></thead>
      <tbody>${linhas.map((cols, i) => `<tr><td class="col-n">${i + 1}</td>${cols.map((v, j) => `<td class="${cabecalhos[j].classe || ''}">${escapeHtml(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>`;
}

function codigosNaUrl(base, codigos) {
  return codigos ? `${base}${base.includes('?') ? '&' : '?'}codigos=${encodeURIComponent(codigos.join(','))}` : base;
}

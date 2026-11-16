// barra de progresso compartilhada (estilo em estilo.css, classe .progresso). Uso:
//   const barra = criarBarraProgresso(document.getElementById('progresso'));
//   const parar = barra.acompanhar('/api/.../status');  // consulta o servidor a cada 1s
//   ... await fetch da sincronizacao ...
//   parar();
// O endpoint de status deve responder { syncInProgress, progresso: { etapa?, concluidas, total, atual? } | null }.
// progresso null (ou ainda sem nada concluido/em andamento) = barra animada "Conectando ao Athus...".
function criarBarraProgresso(el) {
  el.classList.add('progresso');
  el.innerHTML = '<div class="trilho"><div class="barra"></div></div><div class="texto"></div>';
  el.hidden = true;
  const barra = el.querySelector('.barra');
  const texto = el.querySelector('.texto');

  function mostrar(p) {
    el.hidden = false;
    if (!p || !p.total || (p.concluidas === 0 && !p.atual)) {
      barra.classList.add('indeterminada');
      barra.style.width = '';
      texto.textContent = (p && p.etapa) ? `${p.etapa}...` : 'Conectando ao Athus...';
      return;
    }
    barra.classList.remove('indeterminada');
    const pct = Math.round((p.concluidas / p.total) * 100);
    barra.style.width = pct + '%';
    texto.textContent = (p.etapa ? `${p.etapa}: ` : '')
      + `${p.concluidas} de ${p.total} — ${pct}%`
      + (p.atual ? ` · ${p.atual}` : '');
  }

  function esconder() {
    el.hidden = true;
    barra.classList.remove('indeterminada');
    barra.style.width = '0';
  }

  function acompanhar(statusUrl) {
    let terminou = false;
    mostrar(null);
    const poll = setInterval(async () => {
      try {
        const st = await (await fetch(statusUrl)).json();
        if (st.syncInProgress && !terminou) mostrar(st.progresso);
      } catch { /* ignora falha pontual de polling */ }
    }, 1000);
    return () => {
      terminou = true;
      clearInterval(poll);
      esconder();
    };
  }

  // espera uma sincronizacao ja em andamento (iniciada em outra aba/por outra pessoa) terminar,
  // mostrando o progresso dela
  async function aguardarEmAndamento(statusUrl) {
    const parar = acompanhar(statusUrl);
    try {
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        try {
          const st = await (await fetch(statusUrl)).json();
          if (!st.syncInProgress) return;
        } catch { /* tenta de novo */ }
      }
    } finally {
      parar();
    }
  }

  return { mostrar, esconder, acompanhar, aguardarEmAndamento };
}

// inicia uma sincronizacao (requer erros.js). Retorna { emAndamento: true } se ja havia outra
// rodando (EF-201/EF-301), ou os dados em caso de sucesso; lanca ErroTela com codigo nos demais casos
async function iniciarSync(url, opcoes) {
  try {
    return await fetchApi(url, { method: 'POST', ...opcoes }, 'EF-900');
  } catch (err) {
    if (err.codigo === 'EF-201' || err.codigo === 'EF-301') return { emAndamento: true };
    throw err;
  }
}

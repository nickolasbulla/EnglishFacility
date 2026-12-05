// Só leitura: abre o cadastro de uma turma e mostra como é o campo Professor (não salva nada)
const { withLoggedInPage } = require('../src/erpClient');
const { gotoTurmaPage, abrirCadastroDaTurma } = require('../src/turmas');

(async () => {
  const codigo = process.argv[2] || '324846';
  await withLoggedInPage(async (page) => {
    await gotoTurmaPage(page);
    const linha = await abrirCadastroDaTurma(page, codigo);
    console.log('linha da tabela:', linha);
    const info = await page.evaluate(() => {
      const all = Array.from(document.querySelectorAll('td, label, span'));
      const labels = all.filter((l) => /professor/i.test(l.textContent.trim()) && l.textContent.trim().length < 40);
      return labels.map((l) => {
        const cont = l.parentElement;
        const campos = Array.from(cont.querySelectorAll('input, select')).map((c) => ({
          tag: c.tagName, id: c.id, name: c.name, type: c.type, value: c.value,
          opcoes: c.tagName === 'SELECT' ? Array.from(c.options).map((o) => `${o.value}=${o.textContent.trim()}`) : undefined,
        }));
        return { texto: l.textContent.trim(), tag: l.tagName, parentHtml: cont.outerHTML.slice(0, 1500), campos };
      });
    });
    console.log(JSON.stringify(info, null, 2));
    const livroId = await page.evaluate(() => document.querySelector('#acLivroTurma_input') ? 'tem acLivroTurma' : 'sem acLivroTurma');
    console.log(livroId);
    const ids = await page.$$eval('input[id$=_input], select', (els) => els.map((e) => `${e.tagName}#${e.id}=${e.value}`));
    console.log(ids.join('\n'));
  });
})().catch((e) => { console.error(e); process.exit(1); });

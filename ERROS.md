# Códigos de erro — Turmatic

Todo erro do sistema aparece com um código `EF-xxx`:

- **Na tela:** `Erro EF-203: Falha ao ler os alunos de uma turma no Athus. (turma 324862)`
- **No console do servidor:** `[EF-203] Falha ao ler os alunos de uma turma no Athus. (turma 324862)`, seguido da linha `causa:` com o erro técnico original.

Procure o código abaixo para saber o que aconteceu e o que fazer.

| Faixa | Área |
|---|---|
| EF-0xx | Configuração e inicialização |
| EF-1xx | Conexão e login no Athus |
| EF-2xx | Sincronização de turmas |
| EF-3xx | Sincronização de tarefas |
| EF-4xx | Consultas e geração de PDF |
| EF-5xx | Tela (navegador) |
| EF-6xx | Troca de livro (grava no Athus) |
| EF-7xx | Troca de professor (grava no Athus) |
| EF-9xx | Inesperados |

> **Erros de "falha ao ler/abrir ... no Athus"** (EF-202 a EF-205, EF-303, EF-304, EF-306) têm quase sempre uma destas duas causas:
> 1. **O Athus está lento ou instável.** O sistema espera até 30 s pela resposta. Tente de novo mais tarde.
> 2. **O Athus mudou a tela** (nome de menu, campo, botão). Se o erro se repete sempre no mesmo ponto, o código de automação precisa ser ajustado. A linha `causa:` no console mostra qual elemento não foi encontrado.

---

## EF-0xx — Configuração e inicialização

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-001** | Configuração incompleta: faltam variáveis no arquivo .env. | O arquivo `.env` não existe ou falta `ATHUS_URL`, `ATHUS_USER` ou `ATHUS_PASS`. O detalhe mostra quais faltam. | Criar ou completar o `.env` na raiz do projeto. |
| **EF-002** | Não foi possível abrir o navegador automatizado (Playwright). | O Chromium do Playwright não está instalado ou foi apagado (comum depois de atualizar o Playwright). | Rodar `npx playwright install chromium`. |
| **EF-003** | A porta do servidor já está em uso. | Já existe outro servidor (ou outro programa) usando a porta 3000. | Fechar o outro servidor, ou iniciar em outra porta: `PORT=3001 npm start`. |
| **EF-004** | Modelo da chamada (pasta modelos/) ausente ou inválido. | O arquivo `modelos/chamada.xlsx` (turmas regulares) ou `modelos/chamada-kids.xlsx` (turmas Kids) foi apagado, renomeado, ou as abas `Plan1`/`Plan2` foram renomeadas. O detalhe mostra qual. | Restaurar o arquivo pelo git (`git checkout -- modelos/`). |

## EF-1xx — Conexão e login no Athus

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-101** | Não foi possível acessar o Athus. | Sem internet, Athus fora do ar ou `ATHUS_URL` errada no `.env`. | Abrir o Athus no navegador para ver se está no ar e conferir a URL no `.env`. |
| **EF-102** | Login no Athus recusado (usuário ou senha inválidos). | A senha do Athus foi trocada ou o usuário foi bloqueado. | Atualizar `ATHUS_USER`/`ATHUS_PASS` no `.env` e reiniciar o servidor. |
| **EF-103** | Falha ao fazer login no Athus. | A tela de login do Athus mudou (campos ou botão com outro nome) ou demorou a responder. | Tentar de novo. Se persistir, a automação do login precisa ser ajustada. |

## EF-2xx — Sincronização de turmas ("Atualizar todas" na página Turmas)

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-201** | Já existe uma sincronização de turmas em andamento. | Alguém (ou outra aba) já clicou em "Atualizar todas" na página Turmas. A tela passa a acompanhar essa sincronização automaticamente, então normalmente este erro nem aparece. | Esperar terminar. |
| **EF-202** | Falha ao ler a lista de turmas no Athus. | Athus lento, ou a tela Cadastro > Turma mudou. | Ver o quadro no topo. |
| **EF-203** | Falha ao ler os alunos de uma turma no Athus. | Athus lento, ou a turma (detalhe) não abriu. | Ver o quadro no topo. O detalhe mostra a turma. |
| **EF-204** | Falha ao abrir o cadastro de alunos no Athus. | Athus lento, ou a tela Cadastro > Aluno / botão "Procurar" mudou. | Ver o quadro no topo. |
| **EF-205** | Falha ao buscar a data de nascimento de um aluno no Athus. | Athus lento, ou o filtro da tabela de alunos mudou. | Ver o quadro no topo. O detalhe mostra o aluno. |
| **EF-206** | Falha ao salvar as turmas no banco local. | Problema no arquivo `data/athus.db` (disco cheio, arquivo bloqueado ou corrompido). Nada é salvo pela metade: os dados anteriores continuam intactos. | Verificar espaço em disco e se outro programa está com o banco aberto. |

Se qualquer erro EF-2xx acontecer, a sincronização inteira é cancelada e os dados salvos anteriormente continuam como estavam.

## EF-3xx — Sincronização de tarefas ("Atualizar selecionadas" / "Atualizar todas" na página Tarefas)

Exceto EF-301, estes erros são **por turma**: a turma com erro é pulada (os dados antigos dela são mantidos) e as demais continuam. No fim a tela mostra, por exemplo, `Falharam: 454316 (EF-305)`.

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-301** | Já existe uma sincronização de tarefas em andamento. | Outra sincronização de tarefas está rodando. A tela passa a acompanhá-la automaticamente. | Esperar terminar. |
| **EF-302** | Turma não encontrada nos dados salvos — sincronize as turmas primeiro. | A turma pedida não está no banco local (turma nova ou removida). | Rodar "Atualizar todas" na página Turmas e depois as tarefas. |
| **EF-303** | Falha ao ler o livro e os alunos da turma no Athus. | Athus lento, ou o campo "Livro" / a tabela de alunos no cadastro da turma mudou. | Ver o quadro no topo. |
| **EF-304** | Falha ao abrir o relatório "Atividades homework" no Athus. | Athus lento, ou o menu Relatórios > Pedagógico > Atividades homework mudou de nome ou lugar. | Ver o quadro no topo. |
| **EF-305** | Turma não encontrada no relatório "Atividades homework" do Athus. | A turma foi excluída ou inativada no Athus depois da última sincronização de turmas. | Rodar "Atualizar todas" na página Turmas. |
| **EF-306** | O Athus não gerou o PDF do relatório de homework. | O Athus demorou mais de 15 s para gerar o PDF, ou deu erro ao gerar. | Tentar de novo só essa turma ("Atualizar selecionadas"). |
| **EF-307** | Falha ao ler o PDF do relatório de homework. | O PDF veio vazio, corrompido ou num formato diferente do esperado. | Gerar o relatório manualmente no Athus para ver se ele abre. Se o layout mudou, a leitura do PDF precisa ser ajustada. |
| **EF-308** | Falha ao salvar os dados da turma (alunos ou tarefas) no banco local. | Problema no arquivo `data/athus.db` (ver EF-206). | Ver EF-206. |
| **EF-309** | Turma não encontrada no cadastro de turmas do Athus (excluída?). | A turma foi excluída no Athus depois da última sincronização de turmas. Também pode aparecer na sincronização de turmas, se a turma for excluída enquanto ela roda. | Rodar "Atualizar todas" na página Turmas. |

## EF-4xx — Consultas e geração de PDF / XLSX

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-401** | Turma não encontrada. | O código da turma não existe nos dados salvos (removida na última sincronização). | Recarregar a página (F5) e escolher a turma de novo. |
| **EF-402** | Falha ao gerar o PDF da turma. | O navegador automatizado não abriu (ver EF-002) ou faltou memória. | Tentar de novo. A linha `causa:` no console mostra o motivo. |
| **EF-403** | Falha ao gerar o PDF das turmas (selecionadas ou todas). | Igual a EF-402. | Igual a EF-402. |
| **EF-404** | Falha ao gerar o PDF de tarefas. | Igual a EF-402. | Igual a EF-402. |
| **EF-405** | A turma tem mais alunos do que as linhas do modelo de chamada (13 regular, 12 Kids). | A turma passou do limite de linhas do modelo (13 no regular, 12 no Kids). O detalhe mostra a turma, a quantidade e o modelo. | Avisar o responsável pelo sistema: o modelo de chamada precisa ganhar linhas. |
| **EF-406** | Falha ao gerar o XLSX da chamada. | Erro ao preencher o modelo ou ao montar o .zip. | Tentar de novo. A linha `causa:` no console mostra o motivo. |
| **EF-407** | O aluno escolhido para o nome do arquivo não está nessa turma. | O aluno saiu da turma numa sincronização e a tela estava com dados velhos. | Recarregar a página e escolher outro aluno. |

Os erros de PDF e de XLSX aparecem como uma página de texto com o código (`"codigo": "EF-40x"`), porque o arquivo é aberto direto pelo navegador.

## EF-5xx — Tela (navegador)

Estes erros acontecem na página aberta no navegador, não no servidor. Mais detalhes no console do navegador (F12 > Console).

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-501** | Não foi possível conectar ao servidor. Verifique se ele está rodando. | O servidor (`npm start`) foi fechado ou caiu. | Iniciar o servidor de novo e recarregar a página. |
| **EF-502** | Falha ao carregar os dados iniciais da página de turmas. | Erro no servidor ao ler o banco local. | Recarregar a página. Se persistir, ver o console do servidor. |
| **EF-503** | Falha ao buscar os alunos das turmas. | Erro no servidor ao ler o banco local. | Igual a EF-502. |
| **EF-504** | Falha ao carregar a lista de turmas da página de tarefas. | Erro no servidor ao ler o banco local. | Igual a EF-502. |
| **EF-505** | Falha ao carregar a grade de tarefas da turma. | Turma removida (ver EF-401) ou erro ao ler o banco local. | Recarregar a página. |
| **EF-506** | Resposta inválida do servidor. | O servidor respondeu algo que não é o esperado (por exemplo, uma página de erro em vez de dados). | Reiniciar o servidor e recarregar a página. |
| **EF-507** | Falha ao pedir a troca de livro ao servidor. | O servidor caiu ou não respondeu durante a troca. | **Conferir no Athus** se o livro e a aula foram gravados antes de tentar de novo. |
| **EF-508** | Falha ao pedir a troca de professor ao servidor. | O servidor caiu ou não respondeu durante a troca. | **Conferir no Athus** (Cadastros > Turma) qual professor ficou gravado antes de tentar de novo. |
| **EF-509** | Falha ao salvar o aluno que dá nome ao arquivo de chamada. | O servidor caiu ou não respondeu. | Recarregar a página e marcar de novo. |

## EF-6xx — Troca de livro (botão "Mudar livro", no detalhe da turma)

A troca faz dois passos no Athus: **(1)** troca o livro em Cadastros > Turma e salva; **(2)** em Pedagógico e Retenção > Diário de aula, carrega a turma, adiciona a lição 1A com a data de hoje (todos os alunos presentes) e salva. Cada passo é conferido relendo o Athus. **Atenção ao código:** EF-601 a EF-604 = nada da aula foi lançado; EF-605 a EF-607 = **o livro já foi trocado**, só falta lançar a aula.

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-601** | Livro não reconhecido (fora da lista do sistema ou inexistente no Athus). | O livro escolhido não aparece nas sugestões do campo Livro do Athus (renomeado ou removido). | Conferir o nome do livro em Cadastros > Turma no Athus. Se mudou, ajustar a lista em `src/mudarLivro.js`. |
| **EF-602** | Falha ao trocar o livro no cadastro da turma no Athus. Nada foi gravado. | Athus lento, ou a tela de turma mudou. | Tentar de novo. Se repetir, ver a linha `causa:` no console. |
| **EF-603** | A turma já está nesse livro. | A turma já tinha sido trocada (talvez direto no Athus) e os dados da tela estavam velhos. | Clicar em "Atualizar todas". Se ainda faltar a aula, lançar pelo Athus. |
| **EF-604** | O Athus não gravou o livro novo no cadastro da turma. A aula não foi lançada. | O Athus recusou o salvamento (o detalhe traz a mensagem do Athus, se houver). | Abrir a turma no Athus e salvar por lá para ver o motivo. |
| **EF-605** | O livro foi trocado, mas falhou o lançamento da aula no Diário de aula. | Athus lento, ou a tela do Diário mudou. | **Não** trocar o livro de novo: lançar a aula 1A manualmente no Diário de aula. |
| **EF-606** | O livro foi trocado, mas o Diário de aula não carregou a turma corretamente. A aula não foi lançada. | A turma não aparece na lista do Diário, ou o Diário trouxe o livro antigo. | Lançar a aula 1A manualmente no Diário de aula e conferir o livro. |
| **EF-607** | O livro foi trocado, mas o Athus não confirmou o lançamento da aula. | Depois de salvar, o lançamento não apareceu na consulta do dia (o detalhe traz a mensagem do Athus, se houver). | Conferir no Diário de aula > Carregar lançamentos (data de hoje). Se não estiver, lançar manualmente. |
| **EF-608** | Já existe uma troca de livro ou uma sincronização de turmas em andamento. | Outra troca, ou o "Atualizar todas", ainda não terminou. | Esperar terminar e tentar de novo. |

## EF-7xx — Troca de professor (botão "Mudar professor", no detalhe da turma)

A troca abre a turma em Cadastros > Turma no Athus, escolhe o professor novo no campo "Professor", salva e confere relendo o cadastro. A lista de professores da tela vem do próprio Athus (lida no "Atualizar todas" e a cada troca).

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-701** | Professor não encontrado na lista do Athus. | O professor foi removido ou renomeado no Athus depois da última sincronização. | Clicar em "Atualizar todas" para recarregar a lista e escolher de novo. |
| **EF-702** | Falha ao trocar o professor no cadastro da turma no Athus. Nada foi gravado. | Athus lento, ou a tela de turma mudou. | Tentar de novo. Se repetir, ver a linha `causa:` no console. |
| **EF-703** | A turma já é desse professor. | A troca já tinha sido feita (talvez direto no Athus) e os dados da tela estavam velhos. | Clicar em "Atualizar todas". |
| **EF-704** | O Athus não gravou o professor novo no cadastro da turma. | O Athus recusou o salvamento, por exemplo por conflito de horário do professor (o detalhe traz a mensagem do Athus, se houver). | Abrir a turma no Athus e salvar por lá para ver o motivo. |
| **EF-705** | O professor foi salvo no Athus, mas não foi possível conferir. | O Athus ficou lento ao reabrir a turma depois de salvar. | Conferir a turma em Cadastros > Turma no Athus e clicar em "Atualizar todas". |
| **EF-706** | Já existe uma alteração no Athus ou uma sincronização de turmas em andamento. | Outra troca (de livro ou professor), ou o "Atualizar todas", ainda não terminou. | Esperar terminar e tentar de novo. |

## EF-9xx — Inesperados

| Código | Mensagem | Causa provável | O que fazer |
|---|---|---|---|
| **EF-900** | Erro inesperado no servidor. | Uma falha que não se encaixa em nenhum código acima (bug). | Copiar a mensagem e a linha `causa:` do console do servidor para investigação. |

---

*Para desenvolvedores: os códigos do servidor ficam em [`src/erros.js`](src/erros.js) e os da tela em [`public/erros.js`](public/erros.js). Ao criar um código novo, registre-o lá e documente-o aqui.*

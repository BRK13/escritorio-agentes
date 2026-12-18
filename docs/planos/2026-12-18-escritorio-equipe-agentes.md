# Escritório online: equipe de agentes nas 22 estações — Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (ou superpowers:executing-plans). Passos em checkbox (`- [ ]`).

**Objetivo:** no mesmo mapa, Bruno e Lucas nas salas deles e os agentes reais sentados nas 22 estações da revisão 4, cada um sempre na mesma mesa, com placa de nome, digitando quando trabalha e com balão de três pontos quando espera.

**Arquitetura:** a camada `nosso/` ganha uma tabela fixa das 22 estações e uma função pura que transforma as duas fontes (ala A = `aliados` do `/escritorio.json` do hub; ala B = `equipe.json` novo do server) em ocupantes por estação. `aliados.ts` senta cada ocupante no assento `agent-XNN` com `addAgent(..., seatId)` e roda também no modo humano; a sala Chefe sai. O server só lê um arquivo JSON pequeno (escrito por um exportador que roda como `orq`) e aplica a ordem de `ESCRITORIO_EQUIPE_B`. O motor (`office/`) muda em uma linha (ToolOverlay sem etiqueta para os nossos).

**Stack:** TypeScript, React, vitest (`webview-ui`, `server`), Fastify, Python 3 stdlib (exportador).

**Spec:** o brief desta frente (chave `escritorio-equipe-agentes`) + modelo aprovado em `/home/orq/OpenBot/Shared/escritorio-online/equipe-1812/` (`guia.md`, `estacoes.json`, `prints/`). Empilhado sobre PR #10; PR com base `main` e "Empilhado sobre #10".

## Restrições globais

- Não fazer: merge, trabalhar na main, deploy em produção, redesenhar ou inventar visual fora do modelo, ocupar mesa com agente fictício, mudar a regra de movimento das pessoas.
- Layout revisão 4 e pastas `TEAM_*` já importados (não commitados): só commitar; não editar o JSON nem apagar móvel. Grade 29x30, 128 peças.
- Estação = `agent-XNN` (cadeira), `desk-XNN` (mesa), `pc-XNN` (monitor), direção DOWN. Assentos de pessoa `sala-16` (Lucas) e `sala-19` (Bruno) nunca recebem agente.
- Personagens: agentes usam 1 a 4 (campo `palette` de `estacoes.json`); 0 (Bruno) e 5 (Lucas) só para pessoas, via `ESCRITORIO_PESSOAS` (`email=Nome:sala:boneco`).
- Placa: área 28 x 7 px de mapa a partir de (2, 18) do desenho da mesa, fundo `#242334`, nome `#95D4FF` (ala A) ou `#FFC58A` (ala B). Mesa vazia mantém só o número (já está no sprite).
- `example` de `estacoes.json` não é identidade.
- Prova = testes dos arquivos do diff. Suíte toda, tsc e build não rodam antes do PR.
- Worktree sem `npm install`: `ln -s /home/orq/wt/escritorio-7/node_modules node_modules` e `ln -s /home/orq/wt/escritorio-7/webview-ui/node_modules webview-ui/node_modules` (não commitar os links).
- Segredo nunca em arquivo versionado; no relatório só NOME de variável.

## Decisões (e o porquê)

- **(a) Fonte.** O "modo agentes" de fábrica lê transcritos do Claude (`PIXEL_AGENTS_CLAUDE_ROOTS`), não o OpenBot. A fonte que a camada nossa já usa é `/escritorio.json` do hub, chave `aliados` (agentes do Lucas): fica como **ala A**. Os agentes da casa do Bruno estão só em `/home/orq/.config/OpenBot/openbot.db` (`projection_agents` 40 linhas, estado em `projection_deliveries.status`), sem campo de dono: **ala B = o que vem do OpenBot**, **ala A = o que vem de `aliados`**. A distinção é a origem da lista, não um campo.
- **Server não abre o `openbot.db`.** O serviço roda como `escritorio`, o banco é 0600 de `orq`, tem 1.6 GB e guarda conversa de agente; dar leitura a um serviço web é exposição sem ganho. Um exportador de 30 linhas (roda como `orq`, mesmo padrão do `/var/spool/escritorio-lucas`) grava só `id, nome, estado`; o server lê esse arquivo.
- **(b) Vínculo estável = posição numa lista fixa.** Ala A: índice do nome em `NOMES_ALIADOS` (a ordem já é A01..A11 do modelo). Ala B: posição do id em `ESCRITORIO_EQUIPE_B` (posição vazia = mesa vazia). Quem sai deixa a mesa vazia e ninguém anda de lugar; quem volta senta na mesma. Recusados: ordenar por id e preencher (a saída de um desloca todos), hash (colide com 11 lugares), mapa persistente (arquivo de estado para o que a config já resolve). São 40 agentes para 11 mesas: a lista explícita também decide quem entra.
- **Só senta quem veio da fonte.** `aliadosCompletos` (os 11 sempre, cochilando) deixa de alimentar o mapa: mesa sem status fica vazia.
- **(c) Pareamento.** Nada a construir: `pairWorkstations` (`office/layout/workstations.ts`, chamado em `officeState.ts:160,174`) liga a cadeira ao `TEAM_DISPLAY` (`electronics`); `createCharacter` usa `seat.facingDir`; `litWorkstations` acende o PC de quem está ativo. O teste da Tarefa 1 trava isso para as 22.
- **Espera = `showPermissionBubble`** (sprite de três pontos, sem timer). `showWaitingBubble` é o check verde (sinal de conclusão, que o guia veta) e com `awaitingInput` vira etiqueta.
- **Parado não levanta.** O motor faz o inativo levantar e passear (`characters.ts:113-123`). Para os nossos: depois de `setAgentActive(id, false)`, `ch.seatTimer = Infinity` (fica no sprite sentado, mãos paradas). Sem mexer no motor.
- **(d) Placa = overlay HTML** em `Painel.tsx`, ancorada à peça `desk-XNN` do layout com `overlayProjection` (mesmo padrão de `.n-nome`). Substitui a etiqueta `.n-nome` sobre a cabeça. O balão só aparece no `ToolOverlay` para ids da lista `agents`: passamos os 22 ids e o `ToolOverlay` devolve só o balão para id nosso (sem painel de etiqueta nem botão de fechar).
- **Ids dos bonecos por estação:** `-(índice+1)`, A01 = -1 ... B11 = -22 (ala A mantém os ids de hoje). `ID_CHEFE` e tudo do Chefe saem.

## Foco da revisão

1. `aliados` vazio ou `equipe.json` fora do ar: mapa abre, pessoas andam, mesas vazias, nenhum erro (teste na Tarefa 1 e 3).
2. Agente some da fonte e volta: mesma mesa; os vizinhos não mudam de lugar (teste na Tarefa 1 e 4).
3. Arquivo do exportador velho (exportador parado): ninguém fica "digitando" para sempre; passa a `parado` (teste na Tarefa 3).
4. Reconexão do `/ws/presenca` (`ola` de novo): os agentes continuam sentados, sem piscar (teste na Tarefa 4).
5. Nome longo (`Enheduanna`, `Tech-Lead`) na placa em zoom baixo: cabe ou encurta, nome completo no `title` e no cartão (teste de `nomeCurto` na Tarefa 1; print na Tarefa 6).

---

### Task 1: tabela das estações e ocupantes (puro)

**Arquivos:**
- Criar: `webview-ui/src/nosso/estacoes.ts`
- Teste: `webview-ui/test/nosso-estacoes.test.ts`

**Interfaces (produz):**
```ts
export interface Estacao { chave: string; ala: 'A' | 'B'; paleta: 1 | 2 | 3 | 4 }
export const ESTACOES: readonly Estacao[]; // 22, ordem A01..A11, B01..B11
export const idDaEstacao = (chave: string): number; // A01 -> -1 ... B11 -> -22; chave desconhecida -> 0
export const IDS_EQUIPE: readonly number[]; // os 22 ids
export interface MembroB { estacao: string; id: string; nome: string; estado: string }
export interface Ocupante { estacao: Estacao; id: number; nome: string; estado: EstadoBoneco; aliado?: Aliado }
export function ocupantes(aliados: Aliado[], equipeB: unknown, agora: Date): Ocupante[];
export function nomeCurto(nome: string): string;
```
Paletas (de `estacoes.json`): A01..A11 = 2,3,1,4,3,1,4,2,1,4,2; B01..B11 = 1,4,2,3,4,2,3,1,2,3,1.

- [ ] **Passo 1: teste que falha.** Carregar o layout como em `test/nosso-pessoas.test.ts` e afirmar:
  - `ESTACOES.length === 22`; toda `paleta` em `[1,2,3,4]`; nenhuma é 0 nem 5; `ESTACOES[0]` = `{chave:'A01', ala:'A', paleta:2}`, `ESTACOES[21]` = `{chave:'B11', ala:'B', paleta:1}`.
  - para cada estação, com `os = new OfficeState(layout)`: `os.seats.has('agent-'+chave)`, `os.seats.get(...).facingDir === Direction.DOWN`, `os.seatWorkstations.get('agent-'+chave) === 'pc-'+chave`, e o layout tem a peça `desk-`+chave uma linha abaixo da cadeira.
  - nenhuma estação usa `sala-16` nem `sala-19`.
  - `ocupantes([{agente:'Hermes', estado:'trabalhando', em: agora}], null, agora)` devolve 1 item: estação `A03`, id `-3`, estado `trabalhando`.
  - nome fora de `NOMES_ALIADOS` é descartado; `ocupantes([], undefined, agora)` e `ocupantes([], {equipe:'x'}, agora)` devolvem `[]`.
  - `equipeB = {equipe:[{estacao:'B02', id:'x', nome:'Inanna', estado:'esperando'}]}` devolve estação `B02`, id `-13`, `esperando`; `estacao:'A01'`, `estacao:'B12'` e estado desconhecido (vira `parado`) cobertos.
  - estabilidade: lista com Atlas+Hermes e depois só Hermes: Hermes segue em `A03` com o mesmo id.
  - `nomeCurto('Utu') === 'Utu'`; `nomeCurto('Enheduanna')` tem no máximo 9 caracteres e termina em `.`; `nomeCurto('')` === `''`.
- [ ] **Passo 2:** `cd webview-ui && ../node_modules/.bin/vitest run test/nosso-estacoes.test.ts` falha (módulo não existe).
- [ ] **Passo 3: implementar.** Ala A usa `estadoAliado` (de `escritorio.ts`) e o índice em `NOMES_ALIADOS`. Ala B: validar cada item (`estacao` começa com `B` e existe, `nome` string não vazia), estado aceito = `trabalhando | esperando`, resto `parado`. `nomeCurto`: até 9 caracteres fica inteiro; acima, 8 primeiros + `.`.
- [ ] **Passo 4:** o mesmo comando passa.
- [ ] **Passo 5:** commit `feat(escritorio): tabela das 22 estações e ocupantes por fonte` junto com o layout revisão 4 e as pastas `TEAM_*`.

### Task 2: índices exclusivos das pessoas

**Arquivos:**
- Teste: `server/__tests__/escritorioConfig.test.ts` (acrescentar), `webview-ui/test/nosso-estacoes.test.ts` (já cobre o lado dos agentes)

- [ ] **Passo 1:** teste novo: `lerConfigEscritorio({ESCRITORIO_MODO:'humano', ESCRITORIO_PESSOAS:'b@x.test=Bruno:Bruno:0,l@x.test=Lucas:Lucas:5'})` dá `boneco` 0 e 5. `lerPessoas` já aceita `:boneco`; se passar de primeira, é só trava de regressão, sem código novo.
- [ ] **Passo 2:** `cd server && ../node_modules/.bin/vitest run __tests__/escritorioConfig.test.ts` passa.
- [ ] **Passo 3:** anotar no corpo do PR, em "Deploy (não feito)": `ESCRITORIO_PESSOAS` precisa terminar em `:0` (Bruno) e `:5` (Lucas). Commit junto com a Tarefa 3.

### Task 3: ala B no server (`equipe.json`) e exportador

**Arquivos:**
- Criar: `server/src/escritorio/equipe.ts`, `scripts/escritorio-equipe-export.py`
- Modificar: `server/src/escritorio/config.ts` (dois campos), `server/src/httpServer.ts:167` (rota ao lado de `registerPresencaRoute`)
- Teste: `server/__tests__/escritorioEquipe.test.ts`, `server/__tests__/escritorioWs.test.ts` (um caso da rota)

**Interfaces (produz):**
```ts
// config.ts, em ConfigEscritorio
equipeB: readonly string[];   // ESCRITORIO_EQUIPE_B: ids do OpenBot separados por vírgula; posição = B01..B11; vazio = mesa vazia; do 12º em diante ignora
equipeArquivo: string;        // ESCRITORIO_EQUIPE_ARQUIVO; '' = sem ala B
// equipe.ts
export const VELHO_MS = 5 * 60_000;
export function montarEquipeB(ordem: readonly string[], bruto: unknown, agora: number): MembroB[]; // {estacao,id,nome,estado}
export function lerEquipe(cfg: ConfigEscritorio, agora?: number): MembroB[]; // lê o arquivo; erro ou ausente -> []
```
Contrato do arquivo: `{"em": "<ISO>", "agentes": [{"id": "...", "nome": "...", "estado": "trabalhando|esperando|parado"}]}`. Rota: `GET /equipe.json` responde `{ equipe: MembroB[] }` com `cache-control: no-store`; só existe com `options.escritorio`.

- [ ] **Passo 1: teste que falha** (`escritorioEquipe.test.ts`):
  - ordem `['a','','c']` + agentes a, b, c: devolve `B01` (a) e `B03` (c); `b` fora; nada em `B02`.
  - id da ordem que não está no arquivo: mesa vazia, os outros não mudam de estação.
  - `em` mais velho que `VELHO_MS`, ou ausente: todos `parado`.
  - `bruto` = `null`, `'x'`, `{agentes: 3}`: `[]`. Ordem com 13 ids: no máximo 11 itens.
  - `lerConfigEscritorio` com `ESCRITORIO_EQUIPE_B=' a, ,c '` dá `['a','','c']`; ausente dá `[]`.
  - `lerEquipe` com caminho inexistente e com arquivo de JSON quebrado (em `os.tmpdir()`): `[]`.
- [ ] **Passo 2:** `cd server && ../node_modules/.bin/vitest run __tests__/escritorioEquipe.test.ts` falha.
- [ ] **Passo 3:** implementar `equipe.ts` e os dois campos da config. `lerEquipe` usa `fs.readFileSync` dentro de `try`.
- [ ] **Passo 4:** caso novo em `escritorioWs.test.ts`: com `escritorio` e arquivo temporário, `fetch('http://127.0.0.1:<porta>/equipe.json')` devolve o membro em `B01`; sem a opção `escritorio`, não devolve JSON de equipe. Implementar a rota. Rodar `cd server && ../node_modules/.bin/vitest run __tests__/escritorioEquipe.test.ts __tests__/escritorioWs.test.ts __tests__/escritorioConfig.test.ts`.
- [ ] **Passo 5: exportador** `scripts/escritorio-equipe-export.py <saida.json>`: abre `file:/home/orq/.config/OpenBot/openbot.db?mode=ro` (caminho por `OPENBOT_DB`), lê `agent_id` e `name` de `projection_agents.agent_json` e os `status` de `projection_deliveries` por `recipient_agent_id` (mesma consulta de `/home/orq/openbot/fila-despacho.py:63-67`); estado = `trabalhando` se há `running`, senão `esperando` se há `waiting`, senão `parado`; grava em arquivo temporário e `os.replace`, modo 0644. Função `estado(statuses)` com `--teste` que roda três `assert`. Conferir: `python3 -I scripts/escritorio-equipe-export.py --teste` e uma rodada real para `/tmp/equipe-teste/equipe.json` (40 agentes, sem nada além de id, nome, estado).
- [ ] **Passo 6:** commit `feat(escritorio): ala B servida em /equipe.json a partir do exportador do OpenBot`.

### Task 4: sentar os agentes, modo único, fim do Chefe

**Arquivos:**
- Modificar: `webview-ui/src/nosso/aliados.ts` (inteiro), `webview-ui/src/nosso/presenca/pessoas.ts:56-62` (`varrerAgentes`), `webview-ui/src/nosso/useEscritorio.ts` (hook da ala B)
- Teste: `webview-ui/test/nosso-pessoas.test.ts` (casos das linhas 50 e 58 mudam), `webview-ui/test/nosso-estacoes.test.ts`

**Interfaces:**
- Consome: `ocupantes`, `Ocupante`, `idDaEstacao`, `IDS_EQUIPE` (Tarefa 1).
- Produz: `sincronizar(os: OfficeState, lista: Ocupante[]): void`; `ehNosso` fica; saem `ID_CHEFE`, `idAliado`, `assentosDaSala`, `tileDaSala`. `useEquipeB(url = './equipe.json', intervaloMs = INTERVALO_MS): unknown` (o corpo cru da última leitura boa; `null` antes e em erro).

- [ ] **Passo 1: testes que falham.**
  - modo `humano`: `sincronizar(os, ocupantes([Hermes trabalhando], {equipe:[B02 esperando]}, agora))` cria os ids -3 e -13, com `seatId` `agent-A03` e `agent-B02`, paleta da tabela, `dir` DOWN; -3 com `isActive` true; -13 com `isActive` false e `bubbleType === 'permission'`.
  - modo `pendente`: não cria nada. Modo `agentes`: cria igual ao humano.
  - nenhum boneco com `seatId` `sala-16` ou `sala-19`; layout sem os assentos `agent-*` (usar `OfficeState` com layout padrão): não cria nada.
  - sai da lista: segunda chamada sem Hermes remove o -3 e libera `agent-A03` (`seat.assigned === false`); volta: mesmo assento.
  - trocou o ocupante da estação (mesmo `estacao`, outro `nome`): o boneco é recriado com o nome novo.
  - parado não levanta: ocupante `parado`, depois `for (i < 600) os.update(1)`: continua `CharacterState.TYPE` no tile do assento.
  - esperando vira trabalhando: `bubbleType` volta a `null`, `isActive` true.
  - `varrerAgentes` remove agente de id positivo e mantém os ids negativos e as pessoas.
  - não existe boneco de id -100 em nenhum caso.
- [ ] **Passo 2:** `cd webview-ui && ../node_modules/.bin/vitest run test/nosso-pessoas.test.ts test/nosso-estacoes.test.ts` falha.
- [ ] **Passo 3: implementar `sincronizar`.** Sai do modo `pendente` apenas. Para cada id de `IDS_EQUIPE` sem ocupante (ou com `directoryName` diferente do nome): `os.removeAgent(id); os.characters.delete(id)`. Para cada ocupante cujo assento existe em `os.seats`: `os.addAgent(id, paleta, 0, 'agent-'+chave, true, nome)`, depois `setAgentActive`, `setAgentTool(id, trabalhando ? 'Edit' : null)`, `showPermissionBubble` ou `clearPermissionBubble`, e `seatTimer = Infinity` quando não trabalha. `varrerAgentes` pula `ehNosso(id)`. `useEquipeB` copia o laço de `useEscritorio` (fetch, `no-store`, intervalo).
- [ ] **Passo 4:** o comando do Passo 2 passa.
- [ ] **Passo 5:** commit `feat(escritorio): agentes sentam nas estações fixas também no modo humano; sai a sala Chefe`.

### Task 5: placa de nome, cartão e balão

**Arquivos:**
- Modificar: `webview-ui/src/nosso/Painel.tsx:99-166,225-262`, `webview-ui/src/nosso/nosso.css:127-138`, `webview-ui/src/App.tsx:692`, `webview-ui/src/office/components/ToolOverlay.tsx:200`
- Teste: `webview-ui/test/nosso-estacoes.test.ts` (posição da placa), `webview-ui/test/nosso-escritorio.test.ts` (rodar; segue passando)

**Interfaces:**
- Produz, em `estacoes.ts`: `placaPx(layout: OfficeLayout, chave: string): { x: number; y: number; w: 28; h: 7 } | null` = canto da peça `desk-`+chave em px de mapa (`col*16 + 2`, `row*16 + 18`).

- [ ] **Passo 1: teste que falha:** `placaPx(layout, 'A01')` = `{x: 1*16+2, y: 16*16+18, w: 28, h: 7}`; `placaPx(layout, 'B11')` = `{x: 23*16+2, y: 26*16+18, w: 28, h: 7}`; chave sem mesa = `null`. Rodar e ver falhar.
- [ ] **Passo 2: `Painel.tsx`.** `const lista = ocupantes(dados?.aliados ?? [], useEquipeB(), agora)`; `sincronizar(officeState, lista)` no efeito (dependências: `dados`, corpo da ala B, `modo`). Trocar o bloco `.n-nome` por um `<span className="n-placa" title={nome}>` por ocupante: `left`/`top` = `p.toScreenX(x)`/`p.toScreenY(y)`, `width`/`height` pela diferença de `toScreenX(x+28)` e `toScreenY(y+7)`, `color` `#95D4FF` na ala A e `#FFC58A` na B, texto `nomeCurto(nome)`. Cartão: `ali` passa a ser o ocupante cujo `id === selecionado`; mostra nome completo e estado; os campos de `aliado` (tarefa, issue, PR, recado) só quando existem. Apagar `cartaoChefe`, a caminhada do Chefe até "Vendas" e os imports mortos.
- [ ] **Passo 3: `nosso.css`.** `.n-placa`: `position:absolute; background:#242334; font: bold 6px Arial, sans-serif` com `font-size` em linha = `min(19, floor(6 * zoom))` px (igual ao modelo), centralizado nos dois eixos, `overflow:hidden; white-space:nowrap; pointer-events:auto`. Remover `.n-nome` só se `Presenca.tsx:71` não usar mais (usa: manter).
- [ ] **Passo 4: balão.** `App.tsx:692`: `agents={[...agents, ...IDS_EQUIPE]}`. `ToolOverlay.tsx`, logo depois de montar `bubbleNode`: id nosso (`ehNosso(id)`) devolve só o balão, como o retorno da linha 201. Assim não há etiqueta dupla nem botão de fechar.
- [ ] **Passo 5:** `cd webview-ui && ../node_modules/.bin/vitest run test/nosso-estacoes.test.ts test/nosso-escritorio.test.ts test/nosso-pessoas.test.ts` passa.
- [ ] **Passo 6:** commit `feat(escritorio): placa de nome na mesa e balão de espera pelo ToolOverlay`.

### Task 6: prova, prints e PR

- [ ] **Passo 1:** `cd webview-ui && ../node_modules/.bin/vitest run test/nosso-pessoas.test.ts test/nosso-proximidade.test.ts test/layoutSerializer.test.ts test/workstations.test.ts test/nosso-estacoes.test.ts test/nosso-escritorio.test.ts test/nosso-assentos.test.ts test/seatedIdle.test.ts` e `cd server && ../node_modules/.bin/vitest run __tests__/escritorioConfig.test.ts __tests__/escritorioEquipe.test.ts __tests__/escritorioWs.test.ts __tests__/escritorioPresenca.test.ts`. Tudo verde.
- [ ] **Passo 2:** subir local em modo humano de teste (receita da seção de identidade de `docs/planos/2026-12-17-escritorio-online.md`: `ESCRITORIO_MODO`, `ESCRITORIO_PESSOAS` com `:0` e `:5`, `ESCRITORIO_IDENTIDADE_TESTE=1`), mais `ESCRITORIO_EQUIPE_ARQUIVO` apontando para a saída real do exportador e `ESCRITORIO_EQUIPE_B` com 11 ids reais. A ala A precisa de `/escritorio.json`: servir localmente um JSON com `aliados` no formato do hub (nomes de `NOMES_ALIADOS`) só para o print, e dizer isso no PR.
- [ ] **Passo 3:** três prints (conjunto, ala A, ala B) ao lado de `prints/equipe.png`, `prints/ala-a-lucas.png`, `prints/ala-b-bruno.png`. Conferir: placa dentro da faixa escura da mesa, cores por ala, mesa vazia só com número, três pontos à direita do rosto e sem check verde, ninguém na sala de pessoa, sem boneco Chefe. Diferença do modelo corrige neste PR.
- [ ] **Passo 4:** UM PR, base `main`, corpo com "Empilhado sobre #10", prints, e a seção "Deploy (não feito)": variáveis novas (`ESCRITORIO_EQUIPE_ARQUIVO`, `ESCRITORIO_EQUIPE_B`), `:0`/`:5` em `ESCRITORIO_PESSOAS`, timer do exportador como `orq`, e que a ala A depende do PR #1764 de `krohnos-privado`. Depois `python3 ~/openbot/utu_veredito.py pedir escritorio-agentes <pr>`.
- [ ] **Passo 5:** `decisão · normal` ao Gilgamesh (sem parar o trabalho): quais 11 agentes ocupam B01..B11 (recomendação: os de `example` da ala B em `estacoes.json`, com `Enki 1` no lugar de `Enki`); e se ala A sem status fica vazia (recomendado) ou mostra os 11 cochilando.

## Fora do escopo (dito para não virar surpresa)

- Instalar o timer do exportador e trocar o `.env` de produção (deploy).
- `aliados` no hub (PR #1764 de `krohnos-privado`, aberto): sem ele a ala A fica vazia em produção.
- Ampliar além de 11 por ala (o guia prevê módulos de quatro; exige layout novo do Ninhursag).
- Estado `cochilando` no mapa (some o "zZ" da etiqueta antiga; segue no cartão).

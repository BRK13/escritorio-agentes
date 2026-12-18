# Escritório online: assento sem colisão — Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development (ou superpowers:executing-plans). Passos em checkbox (`- [ ]`).

**Objetivo:** no modo humano, o boneco da pessoa atravessa cadeira, banco e sofá; mesa, parede e o resto seguem bloqueando.

**Arquitetura:** um arquivo novo em `nosso/presenca/` tira os tiles de assento de `os.blockedTiles`; `usePresenca` chama isso antes de cada `walkToTile` de pessoa. O motor (`office/`) não muda, então o modo antigo (agentes) fica igual.

**Stack:** TypeScript, React, vitest (`webview-ui`).

**Spec:** o brief desta frente (fila do gerente, chave `escritorio-assento-sem-colisao`). Empilhado sobre PR #8 (`fix/escritorio-boneco`); PR com base `main` e "Empilhado sobre #8" no corpo.

## Restrições globais

- NÃO tocar em `webview-ui/src/nosso/presenca/pessoas.ts` (é do PR #8), no layout JSON nem em sprites.
- NÃO mexer em `office/layout/layoutSerializer.ts` nem em `office/layout/tileMap.ts`: o brief lista os dois, mas `getSeatTiles` já é exportado e basta (decisão: menor diff).
- Comportamento dos agentes no modo antigo não muda: `liberarAssentos` só roda depois do `ola` do `/ws/presenca`.
- Prova = testes dos arquivos do diff. Suíte toda e tsc não rodam antes do PR.
- Worktree sem `npm install`: `node_modules` (raiz e `webview-ui/`) já são links para `/home/orq/wt/escritorio-7`.

## Decisões (e o porquê)

- **Só `blockedTiles`, sem recalcular `walkableTiles`.** `walkToTile` e `findPath` leem `blockedTiles`; `walkableTiles` só serve para sorteio de nascimento (`chegada`, pets). Sem recalcular, ninguém nasce em cima de cadeira e o diff é uma linha.
- **Chamar antes de cada caminhada, não no `ola`.** `rebuildFromLayout` (`layoutLoaded`, editor) recria `blockedTiles` com os assentos; chamar em `andarPara` e antes de `aplicarPessoas` cobre o rebuild sem assinar evento. É idempotente e barato (10 assentos).
- **Pessoa não tem `seatId`**, então `withOwnSeatUnblocked` não devolve o assento ao bloqueio.

## Foco da revisão

1. Layout recarregado com a pessoa conectada: assento continua atravessável (teste 4 da Tarefa 1).
2. Modo antigo: sem `ola`, cadeira segue bloqueada para agente (teste 1 da Tarefa 1).
3. Boneco parado em cima da cadeira ou do sofá: desenho sem sumir atrás do móvel nem flutuar (print, Tarefa 2).
4. Pessoa remota que para num assento: anda até lá em vez de teleportar (coberto pela chamada antes de `aplicarPessoas`; conferir no print com duas abas).
5. Pets no modo humano passam a poder cruzar assento no caminho (nascimento não muda). Aceito; nada a testar.

---

### Tarefa 1: `liberarAssentos` + ligação no `usePresenca`

**Arquivos:**
- Criar: `webview-ui/src/nosso/presenca/assentos.ts`
- Criar: `webview-ui/test/nosso-assentos.test.ts`
- Modificar: `webview-ui/src/nosso/presenca/usePresenca.ts` (ramo `pessoas` do `onmessage` e `andarPara`)

**Interface:**
- Produz: `export function liberarAssentos(os: OfficeState): void` — apaga de `os.blockedTiles` cada chave de `getSeatTiles(os.seats)` (`layoutSerializer.js`). Nada mais.

- [ ] **Passo 1: escrever o teste que falha** (`test/nosso-assentos.test.ts`)

Sem catálogo de móveis o `OfficeState` de teste não bloqueia nada (é por isso que `nosso-pessoas.test.ts` não pega o bug). Carregar o catálogo no `beforeAll`, no molde de `test/workstations.test.ts`:

```ts
const a = (id: string, category: string, w: number, h: number, bg = 0) => ({
  id, label: id, category, width: w * 16, height: h * 16,
  footprintW: w, footprintH: h, isDesk: category === 'desks', backgroundTiles: bg,
});
const catalog = [
  a('CUSHIONED_CHAIR_BACK', 'chairs', 1, 1), a('CUSHIONED_CHAIR_FRONT', 'chairs', 1, 1),
  a('SOFA_FRONT', 'chairs', 2, 1), a('DESK_FRONT', 'desks', 3, 2, 1), a('TABLE_FRONT', 'desks', 3, 4, 1),
];
beforeAll(() => {
  expect(buildDynamicCatalog({ catalog, sprites: Object.fromEntries(catalog.map((c) => [c.id, [['x']]])) })).toBe(true);
});
```

`os = new OfficeState(structuredClone(layout))` do `escritorio-online-layout.json` (leitura igual à de `nosso-pessoas.test.ts`). Helper `ir(de, para)`: `os.characters.clear()`, `aplicarPessoas(os, [pessoa n=1 em de], null)`, devolve `os.walkToTile(idPessoa(1), ...para)`; o caminho fica em `os.characters.get(idPessoa(1))!.path`.

Tiles do layout (conferidos): cadeira `4,5`; sofá `2,8` e `3,8`; mesa `DESK_FRONT` `4,4`; mesa `TABLE_FRONT` `14,6`.

Testes e asserções:

1. `sem liberarAssentos a cadeira bloqueia (modo antigo)`: `ir([4,7],[4,5])` é `false`.
2. `pessoa atravessa cadeira e sofá`: após `liberarAssentos(os)`, `ir([4,7],[4,5])` é `true` com caminho `[{col:4,row:6},{col:4,row:5}]`; `ir([1,8],[4,8])` é `true` com caminho `[{col:2,row:8},{col:3,row:8},{col:4,row:8}]`.
3. `mesa continua travando`: após `liberarAssentos(os)`, `ir([4,5],[4,4])` e `ir([14,5],[14,6])` são `false`; `os.blockedTiles.has('4,4')` é `true`.
4. `vale de novo depois de recarregar o layout`: `liberarAssentos(os)`, `os.rebuildFromLayout(structuredClone(layout))`, `ir([4,7],[4,5])` é `false`; `liberarAssentos(os)` duas vezes; `ir([4,7],[4,5])` é `true`.

- [ ] **Passo 2: rodar e ver falhar**

`cd webview-ui && rtk proxy npx vitest run test/nosso-assentos.test.ts` — falha: módulo `assentos.js` não existe.

- [ ] **Passo 3: implementar `liberarAssentos` em `assentos.ts`**

Comentário de uma linha no topo dizendo o porquê (pessoa passa por cima de assento; só `blockedTiles`, `walkableTiles` fica para ninguém nascer na cadeira).

- [ ] **Passo 4: ligar no `usePresenca.ts`** (duas linhas + import)

- ramo `m.type === 'pessoas'`: `liberarAssentos(os)` logo antes de `aplicarPessoas(...)`.
- `andarPara`: `liberarAssentos(os)` antes do `os.walkToTile`, dentro do `if (eu)` (sem `eu`, não roda).

- [ ] **Passo 5: rodar os testes do diff**

`cd webview-ui && rtk proxy npx vitest run test/nosso-pessoas.test.ts test/nosso-assentos.test.ts` — tudo verde.

- [ ] **Passo 6: commit**

`git add webview-ui/src/nosso/presenca/assentos.ts webview-ui/src/nosso/presenca/usePresenca.ts webview-ui/test/nosso-assentos.test.ts docs/planos/2026-12-18-escritorio-assento-sem-colisao.md` e `git commit -m "fix(escritorio): pessoa atravessa cadeira, banco e sofá"`.

### Tarefa 2: conferir na tela e abrir o PR

- [ ] **Passo 1:** subir o servidor em modo humano de teste (`ESCRITORIO_MODO`, `ESCRITORIO_PESSOAS`, `ESCRITORIO_IDENTIDADE_TESTE=1`, como na seção de identidade de `docs/planos/2026-12-17-escritorio-online.md`) e abrir `http://localhost:<porta>/?pessoa=<email do mapa>`.
- [ ] **Passo 2:** dois prints: boneco em cima da cadeira `4,5` (ou cruzando o sofá `2,8`–`3,8`) e boneco parado em `4,5` apertando seta para cima sem entrar na mesa `4,4`. Se o desenho em cima do assento sair errado (item 3 do Foco), corrigir neste PR.
- [ ] **Passo 3:** PR com base `main`, corpo com "Empilhado sobre #8" e os prints; depois `python3 ~/openbot/utu_veredito.py pedir escritorio-agentes <pr>`.

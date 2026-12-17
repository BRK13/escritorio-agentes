# Escritório online (modo humano) — Plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development. Passos em checkbox (`- [ ]`). UM PR com base `main`, branch `feat/escritorio-online`, worktree `/home/orq/wt/enki6-escritorio`.

**Objetivo:** em `painel.krohnos.com/escritorio`, Bruno e Lucas entram com o login do painel, cada um anda com o seu boneco num mapa de três salas (Lucas, Reunião, Bruno) e, ao chegar perto do outro ou entrar na Reunião, entram na mesma sala Jitsi (`meet.psiporai.com`) com mic e vídeo; HUD com toggle de mic e de vídeo; nenhum boneco de agente no mapa.

> **Mudança de 17/12 (Bruno: "o meet vai ser o meet mesmo, não jitsi"):** a chamada é o **Google Meet**, numa sala fixa em `ESCRITORIO_MEET_URL` (só `https://meet.google.com/<código>`; ausente = botão desabilitado; inválido = erro na partida), que o servidor manda no `ola` no lugar do prefixo. O Meet não entra em iframe: `reuniao.ts` abre o link numa aba nomeada ao chegar perto ou entrar na Reunião (`grupoReuniao`, a antiga `salaJitsi` sem prefixo) e o HUD tem só o botão **Entrar na reunião** e uma linha de estado. Mic e vídeo ficam nos controles do Meet. Saíram `jitsi.ts`, `ESCRITORIO_JITSI_PREFIXO`, `meet.psiporai.com` e a decisão `INICIA_LIGADO`. O texto abaixo é o plano original (Jitsi), mantido como histórico.

**Arquitetura (o fluxo inteiro):**
1. Traefik (forwardAuth do painel) entrega o cabeçalho confiável `X-Kronos-Usuario` (e-mail) em toda requisição de `/escritorio/`.
2. `ESCRITORIO_MODO=humano` liga o modo: o `cli.ts` não instala hooks, não escaneia sessões e ignora eventos de hook; a store de agentes fica vazia.
3. Rota WS nova `GET /ws/presenca` (canal separado do `/ws`): o servidor lê o cabeçalho, acha a pessoa em `ESCRITORIO_PESSOAS` e manda `ola` (quem sou eu + prefixo secreto da sala Jitsi). Sem identidade: fecha com 4401.
4. O cliente manda `mover {col,row}` (tile de destino); o servidor guarda a última posição de cada pessoa e devolve a todos o retrato inteiro `pessoas [...]`.
5. O `/ws` de sempre continua entregando assets e layout; no modo humano manda `existingAgents` vazio e o layout do designer (`escritorio-online-layout.json`), ignorando o `layout.json` salvo.
6. O cliente desenha cada pessoa como um `Character` do motor existente (`createCharacter` + `OfficeState.walkToTile`: pathfinding, caminhada e sprites já prontos), com id reservado `900000 + n`.
7. Salas são DADO: vêm de `areas`/`areaTiles` do layout (`Lucas`, `Reunião`, `Bruno`). Trocar o mapa = trocar o JSON.
8. Função pura `salaJitsi(eu, pessoas, mapa, prefixo)` decide a sala: na Reunião => `<prefixo>-reuniao`; perto de alguém na mesma área => `<prefixo>-<ns ordenados>`; senão `null`.
9. `Chamada` (wrapper fino do `JitsiMeetExternalAPI`, fábrica injetável) entra/sai conforme a sala muda e guarda a preferência de mic/vídeo.
10. `Presenca.tsx` desenha nomes, HUD (mic, vídeo) e a janela de vídeo sobre o mapa.

**Stack:** Fastify + @fastify/websocket (servidor), React + canvas do Pixel Agents (cliente), vitest, Jitsi external_api.

**Spec:** brief do gerente (frente "escritório online", colado no brief da fila) + modelo do designer em `/home/orq/OpenBot/Shared/escritorio-online/` (`guia.md`, `layout.json`, `modelo.html`, `mapa.png`, `hud.png`, `hud-desligado.png`). **A pasta do designer já tem o modelo** (chegou 17/12 18:38); o brief dizia "ainda vazio".

## Restrições globais

- Não rodar tsc, build nem suíte inteira (servidor compartilhado). Prova = `npx vitest run --root server <arquivo>` e `npx vitest run --root webview-ui <arquivo>` dos arquivos do diff. Typecheck e lint ficam com o pré-CI do PR; vermelho lá, corrigir no mesmo PR.
- Não tocar em `core/asyncapi.yaml` nem `core/src/messages.ts` (ver "Protocolo").
- Nenhum e-mail, token ou prefixo no código, em log ou em teste (testes usam `b@x.test`, `l@x.test`).
- Não apagar o modo antigo: sem `ESCRITORIO_MODO=humano` nada muda (mapa `default-layout-2.json`, agentes, aliados).
- Código Fastify só em `server/src/httpServer.ts` (regra do CLAUDE.md do repo).
- Não fazer merge, não mexer em systemd/produção. Nomes em português como em `webview-ui/src/nosso/`.
- Visual do HUD e do mapa: seguir `modelo.html`/`hud.png` do designer; não inventar layout.

## Protocolo: canal separado, sem AsyncAPI

Decisão: **WS separado `/ws/presenca` com 3 mensagens JSON próprias**, fora do `core/asyncapi.yaml`. Motivos: (a) em produção Bruno e Lucas chegam sem `?token=`, então o `/ws` os trata como read-only e `handleClientMessage` recusa toda mensagem que não seja `webviewReady` (`clientMessageHandler.ts:168`); pôr `mover` lá exigiria furar esse portão; (b) o AsyncAPI gera `messages.ts` via Modelina com checagem de drift no CI e é contrato também da extensão VS Code, que não tem presença; (c) o diff fica isolado. Se um dia for para o contrato: editar `core/asyncapi.yaml` (mensagem + entrada no canal) e rodar `npm run asyncapi:generate` (`tsx scripts/generate-messages.ts`), nunca editar `messages.ts` à mão.

Mensagens (`/ws/presenca`):
- servidor -> cliente: `{ type: 'ola', eu: { n, nome, sala }, prefixo }` (uma vez, ao conectar)
- servidor -> cliente: `{ type: 'pessoas', pessoas: [{ n, nome, sala, col, row }] }` (retrato inteiro, a cada mudança)
- cliente -> servidor: `{ type: 'mover', col, row }`

Env (todas lidas só no servidor):
- `ESCRITORIO_MODO=humano` liga o modo.
- `ESCRITORIO_PESSOAS="email1=Bruno:Bruno,email2=Lucas:Lucas"` (`email=Nome:sala`; `sala` casa com o rótulo da área do layout, sem diferenciar maiúscula/acento). `n` = posição na lista (0, 1, ...).
- `ESCRITORIO_CABECALHO_USUARIO` (default `x-kronos-usuario`).
- `ESCRITORIO_JITSI_PREFIXO` (`^[A-Za-z0-9]{12,}$`; ausente = aleatório a cada boot; inválido = erro na partida).
- `ESCRITORIO_IDENTIDADE_TESTE=1` aceita `?pessoa=<email>` **só quando o Host é loopback** (`localhost`, `127.0.0.1`, `[::1]`); em produção o Host é `painel.krohnos.com`, então nunca vale.

## Decisão aberta (não trava a execução)

O `guia.md` do designer diz que mic e vídeo **começam desligados** e os botões ficam desabilitados fora da Reunião; o brief do gerente diz que **mic e vídeo ligam** ao encontrar e que o toggle guarda preferência fora da chamada. O plano segue o brief no comportamento e o designer no visual, com uma constante só (`INICIA_LIGADO = true` em `jitsi.ts`). Quem executa sobe `decisão · normal` ao Gilgamesh com essas duas opções (recomendação: brief) e segue; trocar depois é uma linha.

## Foco de revisão

1. Cabeçalho ausente, e-mail fora do mapa ou `?pessoa=` com Host não-loopback: sem boneco e **sem receber o prefixo** (testes nas Tarefas 1 e 2).
2. Entrar e sair rápido da área enquanto o `external_api.js` ainda carrega: não pode sobrar iframe com câmera ligada (teste de corrida na Tarefa 3).
3. `external_api.js` bloqueado (rede, adblock): o mapa e o andar continuam, sem exceção solta, e a próxima mudança de sala tenta de novo (Tarefa 3).
4. `mover` com lixo (string, negativo, fracionário, 9999, campo faltando): ignorado, sem broadcast, sem derrubar o socket (Tarefa 1).
5. Mesma pessoa em duas abas: fechar uma não some com o boneco; fechar a última some e o outro sai da chamada (Tarefa 1).

## Mapa de arquivos e ondas

| Tarefa | Onda | Arquivos (ninguém mais toca) |
|---|---|---|
| 0 Base | 0 (sozinha, antes de tudo) | `webview-ui/public/assets/escritorio-online-layout.json`, `webview-ui/src/nosso/presenca/tipos.ts` |
| 1 Servidor puro | 1 (paralela) | `server/src/escritorio/config.ts`, `server/src/escritorio/presenca.ts`, `server/__tests__/escritorioConfig.test.ts`, `server/__tests__/escritorioPresenca.test.ts` |
| 3 Proximidade + Jitsi | 1 (paralela) | `webview-ui/src/nosso/presenca/proximidade.ts`, `.../jitsi.ts`, `webview-ui/test/nosso-proximidade.test.ts`, `webview-ui/test/nosso-jitsi.test.ts` |
| 4 Pessoas no motor + modo | 1 (paralela) | `webview-ui/src/nosso/presenca/modo.ts`, `.../pessoas.ts`, `webview-ui/src/office/types.ts`, `webview-ui/src/office/engine/characters.ts`, `webview-ui/src/hooks/useExtensionMessages.ts`, `webview-ui/src/nosso/aliados.ts`, `webview-ui/src/nosso/Painel.tsx`, `webview-ui/test/nosso-pessoas.test.ts` |
| 2 Servidor: ligação | 2 (paralela; depende da 1) | `server/src/httpServer.ts`, `server/src/server.ts`, `server/src/cli.ts`, `server/src/clientMessageHandler.ts`, `server/__tests__/escritorioWs.test.ts`, `server/__tests__/clientMessageHandler.test.ts` |
| 5 Cliente: cola e HUD | 2 (paralela; depende de 3 e 4) | `webview-ui/src/nosso/presenca/usePresenca.ts`, `.../Presenca.tsx`, `webview-ui/src/office/components/OfficeCanvas.tsx`, `webview-ui/src/App.tsx`, `webview-ui/src/nosso/nosso.css`, `webview-ui/public/assets/escritorio-online/*.png` |
| 6 PR | 3 | corpo do PR |

---

### Tarefa 0: Base (layout do designer + tipos)

**Arquivos:** criar `webview-ui/public/assets/escritorio-online-layout.json` (cópia byte a byte de `/home/orq/OpenBot/Shared/escritorio-online/layout.json`) e `webview-ui/src/nosso/presenca/tipos.ts`.

O nome não segue `default-layout-{N}.json` de propósito: `loadDefaultLayout` não o pega, então o mapa antigo continua o padrão. O `esbuild.js` já copia `webview-ui/public/assets` para `dist/assets`.

- [ ] **Passo 1:** `cp` do layout. Conferir: `python3 -I -c "import json;d=json.load(open('webview-ui/public/assets/escritorio-online-layout.json'));print(d['cols'],d['rows'],[a['label'] for a in d['areas']])"` imprime `29 13 ['Lucas', 'Reunião', 'Bruno']`.
- [ ] **Passo 2:** `tipos.ts` (só tipos):

```ts
export interface Pessoa { n: number; nome: string; sala: string; col: number; row: number }
export interface Mapa { cols: number; areaTiles?: Array<string | null> }
```

- [ ] **Passo 3:** commit `feat(escritorio): layout do escritório online e tipos de presença`.

---

### Tarefa 1: Servidor puro (config, identidade, estado de presença)

**Arquivos:** criar `server/src/escritorio/config.ts`, `server/src/escritorio/presenca.ts`; testes `server/__tests__/escritorioConfig.test.ts`, `server/__tests__/escritorioPresenca.test.ts`.

**Interfaces (produz):**

```ts
// config.ts
export const WS_CLOSE_SEM_IDENTIDADE = 4401;
export interface PessoaCfg { n: number; nome: string; sala: string }
export interface ConfigEscritorio {
  pessoas: ReadonlyMap<string, PessoaCfg>; // chave: e-mail minúsculo, sem espaços
  cabecalho: string;                       // minúsculo
  prefixo: string;
  identidadeTeste: boolean;
  layout: Record<string, unknown> | null;  // null aqui; o cli.ts preenche
}
/** null quando ESCRITORIO_MODO !== 'humano'. Lança Error se ESCRITORIO_JITSI_PREFIXO vier fora de ^[A-Za-z0-9]{12,}$. */
export function lerConfigEscritorio(env: NodeJS.ProcessEnv): ConfigEscritorio | null;
export function identificar(
  cfg: ConfigEscritorio,
  req: { headers: Record<string, string | string[] | undefined>; url?: string },
): PessoaCfg | null;

// presenca.ts
export interface PessoaPos extends PessoaCfg { col: number; row: number }
export class Presenca {
  /** Registra um socket da pessoa, manda a ele o retrato atual e devolve a função de saída. */
  entrar(p: PessoaCfg, enviar: (m: Record<string, unknown>) => void): () => void;
  /** Só inteiros 0..255; fora disso ignora. Mudou => manda `pessoas` a todos. */
  mover(n: number, col: unknown, row: unknown): void;
  /** Só quem está conectado E já tem posição, ordenado por n. */
  snapshot(): PessoaPos[];
}
```

Regras de `identificar`: (1) cabeçalho `cfg.cabecalho` do tipo string -> `trim().toLowerCase()` -> busca no mapa; (2) senão, se `cfg.identidadeTeste` e o hostname de `req.headers.host` é `localhost`, `127.0.0.1` ou `[::1]` -> `?pessoa=` da `req.url` (parse com `new URL(url, 'http://localhost')`, como em `wsAuth.standaloneTokenValid`); (3) senão `null`. Cabeçalho presente mas desconhecido devolve `null` (não cai no modo teste).

Prefixo aleatório: `crypto.randomBytes(8).toString('hex')`. Entrada malformada de `ESCRITORIO_PESSOAS` (sem `=` ou sem `:`) é pulada; `n` conta só as válidas.

- [ ] **Passo 1: testes que falham** (`escritorioConfig.test.ts`):

```ts
const ENV = { ESCRITORIO_MODO: 'humano', ESCRITORIO_PESSOAS: 'B@x.test=Bruno:Bruno, l@x.test=Lucas:Lucas,lixo', ESCRITORIO_JITSI_PREFIXO: 'abcdef123456' };
it('desligado sem ESCRITORIO_MODO=humano', () => expect(lerConfigEscritorio({})).toBeNull());
it('lê pessoas, cabeçalho padrão e prefixo', () => {
  const c = lerConfigEscritorio(ENV)!;
  expect(c.pessoas.get('b@x.test')).toEqual({ n: 0, nome: 'Bruno', sala: 'Bruno' });
  expect(c.pessoas.get('l@x.test')).toEqual({ n: 1, nome: 'Lucas', sala: 'Lucas' });
  expect(c.pessoas.size).toBe(2);
  expect(c.cabecalho).toBe('x-kronos-usuario');
  expect(c.prefixo).toBe('abcdef123456');
});
it('prefixo ausente vira aleatório não vazio; inválido lança', () => {
  expect(lerConfigEscritorio({ ...ENV, ESCRITORIO_JITSI_PREFIXO: undefined })!.prefixo).toMatch(/^[a-f0-9]{16}$/);
  expect(() => lerConfigEscritorio({ ...ENV, ESCRITORIO_JITSI_PREFIXO: 'curto' })).toThrow();
});
it('identifica pelo cabeçalho, sem diferenciar maiúscula', () =>
  expect(identificar(c, { headers: { 'x-kronos-usuario': ' L@X.test ' } })?.nome).toBe('Lucas'));
it('sem cabeçalho, e-mail desconhecido ou cabeçalho em lista: null', () => { /* três expects toBeNull */ });
it('?pessoa= só vale com ESCRITORIO_IDENTIDADE_TESTE=1 e Host loopback', () => {
  const t = lerConfigEscritorio({ ...ENV, ESCRITORIO_IDENTIDADE_TESTE: '1' })!;
  expect(identificar(t, { headers: { host: 'localhost:3190' }, url: '/ws/presenca?pessoa=b@x.test' })?.nome).toBe('Bruno');
  expect(identificar(t, { headers: { host: 'painel.krohnos.com' }, url: '/ws/presenca?pessoa=b@x.test' })).toBeNull();
  expect(identificar(c, { headers: { host: 'localhost:3190' }, url: '/ws/presenca?pessoa=b@x.test' })).toBeNull();
});
```

`escritorioPresenca.test.ts` (com `B = {n:0,nome:'Bruno',sala:'Bruno'}`, `L = {n:1,...}`, e `caixa()` que devolve `{ msgs, enviar }`):

```ts
it('quem entra recebe o retrato; sem posição ninguém aparece', ...) // entrar(B) => msgs = [{type:'pessoas', pessoas: []}]
it('mover espalha a todos', ...)        // B e L entram; mover(0, 23, 7) => última msg dos dois: pessoas = [{...B, col:23, row:7}]
it('mover com lixo é ignorado', ...)    // '3', -1, 2.5, 9999, undefined => nenhuma msg nova e snapshot() igual
it('duas abas: fechar uma mantém; fechar a última remove e avisa', ...)
it('mover de quem não entrou é ignorado', ...)
```

- [ ] **Passo 2:** `npx vitest run --root server __tests__/escritorioConfig.test.ts __tests__/escritorioPresenca.test.ts` -> FALHA (módulo não existe).
- [ ] **Passo 3:** implementar os dois arquivos (sem Fastify, sem I/O).
- [ ] **Passo 4:** mesmo comando -> PASSA.
- [ ] **Passo 5:** commit `feat(escritorio): identidade por cabeçalho e estado de presença`.

---

### Tarefa 3: Proximidade pura + wrapper do Jitsi

**Arquivos:** criar `webview-ui/src/nosso/presenca/proximidade.ts`, `webview-ui/src/nosso/presenca/jitsi.ts`; testes `webview-ui/test/nosso-proximidade.test.ts`, `webview-ui/test/nosso-jitsi.test.ts`.

**Interfaces:** consome `Pessoa`, `Mapa` de `tipos.ts`. Produz:

```ts
// proximidade.ts
export const RAIO_TILES = 3;
export const AREA_REUNIAO = 'reuniao';
/** minúsculo sem acento: 'Reunião' -> 'reuniao' */
export function chave(s: string): string;
/** chave() do rótulo em areaTiles[row * cols + col], ou null */
export function areaEm(mapa: Mapa, col: number, row: number): string | null;
export function salaJitsi(eu: number, pessoas: Pessoa[], mapa: Mapa, prefixo: string): string | null;

// jitsi.ts
export const DOMINIO_JITSI = 'meet.psiporai.com';
export const INICIA_LIGADO = true; // ver "Decisão aberta"
export interface ApiJitsi {
  executeCommand(cmd: string): void;
  addListener(ev: string, f: (p: { muted: boolean }) => void): void;
  dispose(): void;
}
export type FabricaJitsi = (o: { sala: string; nome: string; mic: boolean; video: boolean; parentNode: unknown }) => Promise<ApiJitsi>;
export class Chamada {
  mic: boolean;   // INICIA_LIGADO
  video: boolean; // INICIA_LIGADO
  sala: string | null;
  constructor(fabrica: FabricaJitsi, aoMudar: () => void);
  sincronizar(sala: string | null, nome: string, parentNode: unknown): Promise<void>;
  alternarMic(): void;
  alternarVideo(): void;
}
export const fabricaJitsi: FabricaJitsi;
```

Regras de `salaJitsi` (nesta ordem):
1. `eu` não está em `pessoas` -> `null`.
2. Minha área é `AREA_REUNIAO` -> `` `${prefixo}-reuniao` `` (mesmo sozinho: é o que deixa um esperar o outro).
3. Grupo = fecho transitivo, a partir de mim, de pessoas que **não** estão na Reunião, estão na **mesma área** (inclusive ambas `null`) e a distância de Chebyshev `max(|dc|,|dr|) <= RAIO_TILES` de alguém do grupo. Mesma área impede chamada através da parede.
4. Grupo só comigo -> `null`; senão `` `${prefixo}-${ns em ordem crescente unidos por '-'}` ``.

Posição usada é a do retrato do servidor (tile de destino), igual para todos os clientes: os dois calculam a mesma sala.

`Chamada`: `sincronizar` com a mesma sala não faz nada; sala diferente descarta a api atual e cria outra; `null` descarta. A fábrica é assíncrona: guardar a sala desejada antes do `await` e, ao voltar, se ela mudou, `dispose()` na api recém-criada. Fábrica que rejeita: `sala = null`, sem exceção para fora. Em chamada, `alternarMic()` chama `executeCommand('toggleAudio')` e o estado vem do evento `audioMuteStatusChanged` (`mic = !muted`, chama `aoMudar`); fora de chamada só inverte `mic` e chama `aoMudar`. Vídeo idem com `toggleVideo`/`videoMuteStatusChanged`.

`fabricaJitsi` (sem teste unitário; é a única parte com DOM): injeta uma vez `<script src="https://meet.psiporai.com/external_api.js">` (promessa em cache; em erro limpa o cache para tentar de novo) e devolve `new JitsiMeetExternalAPI(DOMINIO_JITSI, { roomName: sala, parentNode, width: '100%', height: '100%', userInfo: { displayName: nome }, configOverwrite: { startWithAudioMuted: !mic, startWithVideoMuted: !video, prejoinPageEnabled: false, prejoinConfig: { enabled: false }, disableDeepLinking: true, toolbarButtons: [] }, interfaceConfigOverwrite: { SHOW_JITSI_WATERMARK: false } })`. O servidor Fastify não manda CSP nem Permissions-Policy e o `index.html` não tem meta CSP, então script e iframe de `meet.psiporai.com` passam; a external_api já põe `allow="camera; microphone"` no iframe.

- [ ] **Passo 1: testes que falham.** `nosso-proximidade.test.ts` lê o layout real (`JSON.parse(readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf-8'))`), com `P = 'abcdef123456'` e `p = (n, col, row) => ({ n, nome: 'x', sala: 'x', col, row })`:

```ts
it('chave tira acento', () => expect(chave('Reunião')).toBe('reuniao'));
it('áreas do layout', () => {
  expect(areaEm(mapa, 5, 7)).toBe('lucas'); expect(areaEm(mapa, 11, 7)).toBe('reuniao');
  expect(areaEm(mapa, 23, 7)).toBe('bruno'); expect(areaEm(mapa, 9, 7)).toBeNull(); // porta
});
it('cada um na sua sala: sem chamada', () => expect(salaJitsi(0, [p(0, 23, 7), p(1, 5, 7)], mapa, P)).toBeNull());
it('os dois na Reunião, em pontas opostas: sala reuniao', () => {
  const ps = [p(0, 11, 7), p(1, 17, 7)];
  expect(salaJitsi(0, ps, mapa, P)).toBe(`${P}-reuniao`); expect(salaJitsi(1, ps, mapa, P)).toBe(`${P}-reuniao`);
});
it('sozinho na Reunião: entra', () => expect(salaJitsi(0, [p(0, 11, 7), p(1, 5, 7)], mapa, P)).toBe(`${P}-reuniao`));
it('perto na mesma sala: par ordenado, igual para os dois', () => {
  const ps = [p(1, 5, 7), p(0, 7, 7)];
  expect(salaJitsi(0, ps, mapa, P)).toBe(`${P}-0-1`); expect(salaJitsi(1, ps, mapa, P)).toBe(`${P}-0-1`);
});
it('longe na mesma sala: sai', () => expect(salaJitsi(0, [p(0, 1, 2), p(1, 8, 11)], mapa, P)).toBeNull());
it('colados com parede no meio: quem está fora da Reunião fica sem chamada', () =>
  expect(salaJitsi(1, [p(1, 8, 4), p(0, 10, 4)], mapa, P)).toBeNull());
it('cadeia A-B-C vira um grupo só', () => {
  const ps = [p(0, 2, 7), p(1, 5, 7), p(2, 8, 7)];
  for (const n of [0, 1, 2]) expect(salaJitsi(n, ps, mapa, P)).toBe(`${P}-0-1-2`);
});
it('eu fora do retrato: null', () => expect(salaJitsi(9, [p(0, 5, 7)], mapa, P)).toBeNull());
```

`nosso-jitsi.test.ts`, com fábrica falsa que registra chamadas, devolve api com `vi.fn()` e guarda os listeners:

```ts
it('entra uma vez por sala e passa a preferência', ...)      // sincronizar('a') 2x => fábrica 1x com { sala:'a', mic:true, video:true }
it('longe (null) descarta a chamada', ...)                    // dispose 1x, sala === null
it('troca de sala descarta a antiga e cria a nova', ...)
it('toggle fora da chamada guarda e aplica ao entrar', ...)   // alternarMic() => mic false, aoMudar; sincronizar('a') => fábrica com mic:false
it('toggle em chamada manda o comando e o estado vem do evento', ...) // executeCommand('toggleAudio'); mic só muda após audioMuteStatusChanged({muted:true})
it('corrida: saiu antes da fábrica resolver => api descartada', ...)  // sincronizar('a') pendente; sincronizar(null); resolve => dispose 1x, sala null
it('fábrica rejeita: sem exceção, sala null, tenta de novo depois', ...)
```

- [ ] **Passo 2:** `npx vitest run --root webview-ui test/nosso-proximidade.test.ts test/nosso-jitsi.test.ts` -> FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando -> PASSA.
- [ ] **Passo 5:** commit `feat(escritorio): proximidade pura e chamada Jitsi`.

---

### Tarefa 4: Pessoas no motor de personagens + modo humano no cliente

**Arquivos:** criar `webview-ui/src/nosso/presenca/modo.ts`, `webview-ui/src/nosso/presenca/pessoas.ts`; modificar `webview-ui/src/office/types.ts` (interface `Character`), `webview-ui/src/office/engine/characters.ts` (caso `IDLE`, antes de "Countdown wander timer", ~linha 169), `webview-ui/src/hooks/useExtensionMessages.ts` (topo do `handler`, linha 328), `webview-ui/src/nosso/aliados.ts` (`sincronizar`), `webview-ui/src/nosso/Painel.tsx` (efeito da linha 102); teste `webview-ui/test/nosso-pessoas.test.ts`.

**Interfaces:** consome `Pessoa` de `tipos.ts`. Produz:

```ts
// modo.ts
export type Modo = 'pendente' | 'humano' | 'agentes'; // começa 'pendente'
export function getModo(): Modo;
export function setModo(m: Modo): void;                 // avisa os assinantes
export function assinarModo(f: () => void): () => void; // para useSyncExternalStore
/** true no modo humano para toda mensagem de agente: tipo que casa /^(agent|subagent|existingAgents)/ */
export function ignorarNoModoHumano(tipo: string): boolean;

// pessoas.ts
export const ID_PESSOA_BASE = 900_000;
export const idPessoa: (n: number) => number;
export const ehPessoa: (id: number) => boolean; // id >= ID_PESSOA_BASE
/** Cria, move e remove os bonecos das pessoas conforme o retrato. Não mexe no boneco de `eu` se ele já existe. */
export function aplicarPessoas(os: OfficeState, pessoas: Pessoa[], eu: number | null): void;
/** Remove todo boneco que não é pessoa (agente, sub-agente, aliado, chefe). */
export function varrerAgentes(os: OfficeState): void;
/** Tile livre da área `sala` mais perto do centro dela; qualquer tile livre se a área não existe; null sem tile livre. */
export function chegada(os: OfficeState, sala: string): { col: number; row: number } | null;
/** Setas e WASD -> passo de 1 tile; o resto null. */
export function deltaDaTecla(key: string): { dc: number; dr: number } | null;
```

Como reaproveitar o motor (sem motor novo):
- Boneco de pessoa = `createCharacter(idPessoa(n), n % Math.max(1, getLoadedCharacterCount()), null, null, 0)` (de `office/engine/characters.ts`), com `x/y/tileCol/tileRow` postos no tile (mesmas 4 linhas do ramo "sem assento" de `OfficeState.addAgent`, linhas 508-514), `ehPessoa = true`, `directoryName = nome`, e `os.characters.set(id, ch)`. **Não** usar `addAgent`: ele ocupa um assento e solta o efeito matrix.
- Andar = `os.walkToTile(id, col, row)` (pathfinding e animação de caminhada prontos). Em `aplicarPessoas`, para os outros: se o destino atual do boneco (último item de `ch.path`, ou o tile dele) difere de `{col,row}`, chama `walkToTile`; se devolver `false` (sem caminho), teleporta (põe `x/y/tileCol/tileRow`, `path = []`).
- Parar de vagar: campo novo `ehPessoa?: boolean` em `Character` e uma linha no `IDLE` de `characters.ts`: `if (ch.ehPessoa) break;` antes da contagem do `wanderTimer`. Pessoa nunca fica `isActive`, então nunca senta nem digita.
- Sair: `os.characters.delete(id)` (pessoa não tem assento). `varrerAgentes` usa `os.removeAgent(id)` e depois `os.characters.delete(id)`.

Modo humano no cliente (defesa em profundidade; o servidor já não manda agente):
- `useExtensionMessages.ts`: primeira linha do handler: `if (getModo() === 'humano' && ignorarNoModoHumano(msg.type)) return;`.
- `aliados.ts`: primeira linha de `sincronizar`: `if (getModo() !== 'agentes') return;` (os aliados e o Chefe do PR #3 também são bonecos de agente).
- `Painel.tsx`: `const modo = useSyncExternalStore(assinarModo, getModo);` e `modo` nas dependências do efeito que chama `sincronizar`, para ele rodar de novo quando o modo sai de `pendente`. O resto do painel (trem, moeda) continua; ele já tolera boneco ausente (`if (!ch) return null`, `if (alvo)`).

- [ ] **Passo 1: testes que falham** (`nosso-pessoas.test.ts`; montar o `OfficeState` com o layout real como fazem `webview-ui/test/despawnSeat.test.ts` e `greeter.test.ts`; `afterEach(() => setModo('pendente'))`):

```ts
it('modo humano: zero bonecos de agente', () => {
  setModo('humano');
  sincronizar(os, [], new Date());            // aliados + Chefe do PR #3
  expect(os.characters.size).toBe(0);
  expect(ignorarNoModoHumano('existingAgents')).toBe(true);
  expect(ignorarNoModoHumano('agentCreated')).toBe(true);
  expect(ignorarNoModoHumano('subagentToolStart')).toBe(true);
  expect(ignorarNoModoHumano('layoutLoaded')).toBe(false);
});
it('modo agentes: sincronizar continua criando (modo antigo intacto)', () => {
  setModo('agentes'); sincronizar(os, [], new Date()); expect(os.characters.size).toBeGreaterThan(0);
});
it('varrerAgentes tira agente e deixa pessoa', () => {
  os.addAgent(1); aplicarPessoas(os, [pe(0, 23, 7)], null); varrerAgentes(os);
  expect([...os.characters.keys()]).toEqual([idPessoa(0)]);
});
it('pessoa entra no tile certo, com nome, sem assento', () => {
  aplicarPessoas(os, [pe(1, 5, 7)], null);
  const ch = os.characters.get(idPessoa(1))!;
  expect([ch.tileCol, ch.tileRow, ch.seatId, ch.directoryName, ch.ehPessoa]).toEqual([5, 7, null, 'Lucas', true]);
  expect([...os.seats.values()].some((s) => s.assigned)).toBe(false);
});
it('pessoa remota anda até o novo destino e nunca vagueia', () => {
  aplicarPessoas(os, [pe(1, 5, 7)], null); aplicarPessoas(os, [pe(1, 7, 7)], null);
  for (let i = 0; i < 600; i++) os.update(0.1);   // 60 s: chega e fica
  const ch = os.characters.get(idPessoa(1))!;
  expect([ch.tileCol, ch.tileRow]).toEqual([7, 7]);
});
it('quem saiu do retrato some; o meu boneco não é movido pelo retrato', () => { ... });
it('chegada: tile livre dentro da área pedida', () => {
  const t = chegada(os, 'bruno')!; expect(areaEm(os.getLayout(), t.col, t.row)).toBe('bruno');
});
it('deltaDaTecla', () => {
  expect(deltaDaTecla('ArrowUp')).toEqual({ dc: 0, dr: -1 }); expect(deltaDaTecla('d')).toEqual({ dc: 1, dr: 0 });
  expect(deltaDaTecla('Enter')).toBeNull();
});
```

(`areaEm` vem da Tarefa 3; se ela ainda não estiver no branch na hora, o teste de `chegada` confere com `layout.areaTiles[t.row * layout.cols + t.col] === 'Bruno'`.) Se `os.update` tiver outra assinatura, usar a que `despawnSeat.test.ts` usa.

- [ ] **Passo 2:** `npx vitest run --root webview-ui test/nosso-pessoas.test.ts` -> FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `npx vitest run --root webview-ui test/nosso-pessoas.test.ts test/nosso-escritorio.test.ts test/despawnSeat.test.ts` -> PASSA.
- [ ] **Passo 5:** commit `feat(escritorio): pessoas no motor de personagens e modo humano no cliente`.

---

### Tarefa 2: Servidor — ligar o modo humano e a rota de presença (depende da 1)

**Arquivos:** modificar `server/src/httpServer.ts` (`HttpServerOptions`, `registerWebSocketRoute` linhas 250-347, rota nova), `server/src/server.ts` (opções de `start`, linhas 70-83 e 137-152), `server/src/cli.ts` (linhas 330-515), `server/src/clientMessageHandler.ts` (`ClientMessageContext` linha 76, `handleWebviewReady` linhas 577-762; agentes ~728-750, layout 754-760); testes `server/__tests__/escritorioWs.test.ts` (novo) e `server/__tests__/clientMessageHandler.test.ts` (um caso a mais no bloco `handleWebviewReady ordering`).

**Interfaces:** consome `lerConfigEscritorio`, `identificar`, `ConfigEscritorio`, `WS_CLOSE_SEM_IDENTIDADE`, `Presenca` da Tarefa 1. Produz a opção `escritorio?: ConfigEscritorio` em `HttpServerOptions` e em `PixelAgentsServer.start`, e `humano?: { layout: Record<string, unknown> | null }` em `ClientMessageContext`.

Onde ligar:
- `cli.ts`: logo após `parseArgs`, `const escritorio = lerConfigEscritorio(process.env)`; se ligado, `escritorio.layout = JSON.parse(fs.readFileSync(path.join(distRoot, 'assets', 'escritorio-online-layout.json'), 'utf-8'))` (falha alto se faltar) e um log `Modo escritório humano: N pessoas` (só a contagem). Com `escritorio`: o callback de hook (linha ~356) não chama `runtime.handleHookEvent`; o bloco de instalação de hooks (linhas ~469-503) e o de scan (`startProjectScan`, `startExternalScanning`, `startStaleCheck`, linhas ~505-514) não rodam. Passar `escritorio` em `server.start({...})`.
- `server.ts`: repassar `escritorio` a `createHttpServer`.
- `httpServer.ts`, rota `/ws`: com `options.escritorio`, não assinar `agentAdded`/`agentRemoved` e passar `humano: options.escritorio` no contexto de `handleClientMessage`.
- `httpServer.ts`, rota nova (só registrada com `options.escritorio`): `app.get('/ws/presenca', { websocket: true }, ...)`: mesmo portão de origem (`isAllowedWebSocketOrigin`, fecha com `WS_CLOSE_FORBIDDEN_ORIGIN`); `identificar(cfg, { headers: request.headers, url: request.url })`; `null` -> `socket.close(WS_CLOSE_SEM_IDENTIDADE, 'sem identidade')` **antes de mandar qualquer coisa**; senão `safeSend(ola)`, `const sair = presenca.entrar(p, (m) => safeSend(socket, m))`, `message` -> JSON; `type === 'mover'` -> `presenca.mover(p.n, msg.col, msg.row)` (JSON inválido ignorado, como na rota `/ws`); `close` -> `sair()`. Uma `Presenca` por servidor. O `rewriteUrl` do base path já cobre `/escritorio/ws/presenca`.
- `clientMessageHandler.ts`, `handleWebviewReady`: com `ctx.humano`, o laço de agentes itera lista vazia (`existingAgents` sai com `agents: []`), o layout enviado é `ctx.humano.layout` (ignora `readLayoutFromFile()`, senão um `layout.json` salvo em produção esconderia o mapa novo) e `resendAgentActivity` não roda.

- [ ] **Passo 1: testes que falham.** Em `clientMessageHandler.test.ts`:

```ts
it('modo humano: existingAgents vazio e layout do escritório, mesmo com agente na store', () => {
  store.set(1, createTestAgent({ id: 1 }));
  const layout = { version: 1, marca: 'humano' };
  handleClientMessage({ type: 'webviewReady' }, (m) => sent.push(m), { ...ctx, humano: { layout } });
  expect((sent.find((m) => m.type === 'existingAgents') as { agents: number[] }).agents).toEqual([]);
  expect((sent.find((m) => m.type === 'layoutLoaded') as { layout: unknown }).layout).toEqual(layout);
});
```

`escritorioWs.test.ts`: copiar o arranjo de `server/__tests__/httpServerWs.test.ts` (mock de `os.homedir`, `connectTo(url, headers)`, `waitForMessage`, `SETTLE_MS`), subindo `server.start({ embedded: false, store, escritorio: cfg })` com `cfg = lerConfigEscritorio({ ESCRITORIO_MODO: 'humano', ESCRITORIO_PESSOAS: 'b@x.test=Bruno:Bruno,l@x.test=Lucas:Lucas', ESCRITORIO_JITSI_PREFIXO: 'abcdef123456' })`:

```ts
it('com o cabeçalho: recebe ola com a pessoa e o prefixo', ...)   // { type:'ola', eu:{ n:0, nome:'Bruno', sala:'Bruno' }, prefixo:'abcdef123456' }
it('sem cabeçalho: fecha com 4401 e não recebe ola', ...)
it('e-mail fora do mapa: fecha com 4401', ...)
it('mover de um chega ao outro; fechar tira do retrato', ...)     // B manda {type:'mover',col:23,row:7}; L recebe pessoas com {n:0,col:23,row:7}; B fecha; L recebe pessoas sem n:0
it('modo humano: /ws não anuncia agente criado depois', ...)      // conecta em /ws, webviewReady, store.set(1, agente) => waitForMessage(socket,'agentCreated',500) === null
it('sem a opção escritorio: /ws/presenca não existe', ...)        // accepted === false
```

- [ ] **Passo 2:** `npx vitest run --root server __tests__/escritorioWs.test.ts __tests__/clientMessageHandler.test.ts` -> os novos FALHAM.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `npx vitest run --root server __tests__/escritorioWs.test.ts __tests__/clientMessageHandler.test.ts __tests__/httpServerWs.test.ts __tests__/cli.test.ts` -> PASSA.
- [ ] **Passo 5:** commit `feat(escritorio): modo humano no servidor e rota /ws/presenca`.

---

### Tarefa 5: Cliente — cola, andar, nomes, HUD e vídeo (depende de 3 e 4)

**Arquivos:** criar `webview-ui/src/nosso/presenca/usePresenca.ts`, `webview-ui/src/nosso/presenca/Presenca.tsx`, `webview-ui/public/assets/escritorio-online/` (arte dos botões); modificar `webview-ui/src/office/components/OfficeCanvas.tsx` (props linha 37, `performTap` linha ~617), `webview-ui/src/App.tsx` (linhas ~383 e 552-578), `webview-ui/src/nosso/nosso.css`.

**Interfaces:** consome tudo das Tarefas 3 e 4. Produz:

```ts
// usePresenca.ts
export interface EstadoPresenca {
  eu: { n: number; nome: string; sala: string } | null; // null = espectador ou modo antigo
  pessoas: Pessoa[];
  prefixo: string;
  andarPara(col: number, row: number): void;
}
export function usePresenca(os: OfficeState, layoutPronto: boolean): EstadoPresenca;
// Presenca.tsx
export function PresencaEscritorio(props: { presenca: EstadoPresenca; officeState: OfficeState; containerRef: RefObject<HTMLDivElement | null>; zoom: number; panRef: MutableRefObject<{ x: number; y: number }> }): ReactNode;
// OfficeCanvas.tsx: prop nova
onTileTap?: (col: number, row: number) => void;
```

`usePresenca`:
- Fora do navegador (`!isBrowserRuntime`): `setModo('agentes')` e nada mais.
- Só conecta com `layoutPronto`. URL: mesmo esquema de `transport/index.ts`: `` `${ws|wss}//${location.host}${webSocketPath(location.pathname)}/presenca` `` + `?pessoa=...` se a página tiver esse parâmetro (só serve ao modo teste).
- `ola`: `setModo('humano')`, `varrerAgentes(os)`, guarda `eu` e `prefixo`; se o meu boneco já existe (reconexão), manda `mover` com o tile dele.
- `pessoas`: guarda no estado e `aplicarPessoas(os, pessoas, eu.n)`; se o meu boneco não existe, `chegada(os, eu.sala)` -> `aplicarPessoas(os, [{ ...eu, ...tile }], null)` e manda `mover`.
- Fechou **sem** ter recebido `ola`: código 4401 -> `setModo('humano')` (espectador: mapa sem ninguém, sem HUD); outro código -> `setModo('agentes')` (servidor no modo antigo), sem reconectar. Fechou depois do `ola`: reconecta a cada 3 s.
- `andarPara(col,row)`: `if (os.walkToTile(idPessoa(eu.n), col, row)) envia mover`.
- Teclado (`window` `keydown`): `deltaDaTecla(e.key)`; ignora se o alvo é `input`, `textarea` ou `contenteditable`, ou se o meu boneco está andando (`ch.path.length > 0`: `walkToTile` zera o progresso do passo, e a repetição da tecla travaria o boneco); senão `andarPara(tile + delta)`.

`OfficeCanvas.tsx`: no começo de `performTap`, `if (onTileTap) { const t = screenToTile(clientX, clientY); if (t) onTileTap(t.col, t.row); return; }` (no modo humano clique só anda: sem seleção de boneco, sem terminal).

`App.tsx`: `const presenca = usePresenca(officeState, layoutReady);`, `onTileTap={presenca.eu ? presenca.andarPara : undefined}` no `<OfficeCanvas>`, e `<PresencaEscritorio presenca={presenca} officeState={officeState} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />` ao lado do `<NossoEscritorio>`.

`Presenca.tsx`:
- Sem `presenca.eu`: não desenha nada.
- Nomes: mesmo cálculo do `Painel.tsx` (linhas 120-137): `overlayProjection(...)` e um rótulo por pessoa sobre `os.characters.get(idPessoa(n))`, reposicionado por rAF.
- `Chamada` em `useRef` (`new Chamada(fabricaJitsi, forcarRender)`); efeito em `[pessoas, eu, prefixo]`: `chamada.sincronizar(salaJitsi(eu.n, pessoas, os.getLayout(), prefixo), eu.nome, divVideoRef.current)`; no desmontar e em `pagehide`: `sincronizar(null, ...)`.
- HUD no centro inferior, dois `<button aria-pressed={chamada.mic}>`/`{chamada.video}` com texto de estado ("Microfone ligado"/"desligado", "Vídeo ligado"/"desligado"), chamando `alternarMic`/`alternarVideo`. Funcionam fora da chamada (guardam a preferência).
- Janela de vídeo: `<div ref={divVideoRef} className="n-video" hidden={!chamada.sala}>`, 16:9, à direita sobre o mapa; em tela estreita, abaixo dos controles.
- Visual: copiar de `/home/orq/OpenBot/Shared/escritorio-online/modelo.html` (cores, posição, estados; conferir com `hud.png` e `hud-desligado.png`). A arte dos botões está embutida no `modelo.html` como data URI (objeto `art`, chaves `btn00`, `btn01`, `btn10`, `btn11`): extrair para PNG em `webview-ui/public/assets/escritorio-online/` e usar por `<img>` com caminho relativo (a página vive sob `/escritorio/`). CSS em `nosso.css` com prefixo `n-` como o resto.

Sem teste unitário novo aqui (o vitest do webview roda em `node`, sem DOM; toda a lógica desta tarefa já está nas funções testadas das Tarefas 3 e 4). Não puxar jsdom.

- [ ] **Passo 1:** implementar `usePresenca.ts` e a prop `onTileTap`.
- [ ] **Passo 2:** implementar `Presenca.tsx`, CSS e arte; ligar no `App.tsx`.
- [ ] **Passo 3:** `npx vitest run --root webview-ui test/nosso-pessoas.test.ts test/nosso-proximidade.test.ts test/nosso-jitsi.test.ts test/nosso-escritorio.test.ts test/webSocketPath.test.ts` -> PASSA.
- [ ] **Passo 4:** `npx eslint webview-ui/src/nosso/presenca webview-ui/src/App.tsx webview-ui/src/office/components/OfficeCanvas.tsx` -> sem erro.
- [ ] **Passo 5:** commit `feat(escritorio): andar, nomes, HUD de mic e vídeo e janela Jitsi`.

---

### Tarefa 6: PR único

- [ ] **Passo 1:** rodar de uma vez os testes do diff: `npx vitest run --root server __tests__/escritorioConfig.test.ts __tests__/escritorioPresenca.test.ts __tests__/escritorioWs.test.ts __tests__/clientMessageHandler.test.ts __tests__/httpServerWs.test.ts` e `npx vitest run --root webview-ui test/nosso-pessoas.test.ts test/nosso-proximidade.test.ts test/nosso-jitsi.test.ts test/nosso-escritorio.test.ts`.
- [ ] **Passo 2:** `git push` e `gh pr create --base main` (um PR). Corpo com: as 5 envs (só nomes), a ordem de subida em produção (abaixo), a decisão aberta, e as três linhas `Pulei:`/`Falhou:`/`Assumi sem checar:`.
- [ ] **Passo 3:** `python3 ~/openbot/utu_veredito.py pedir escritorio-agentes <pr>`. Pré-CI vermelho (typecheck, lint): corrigir no mesmo PR.

**Ordem de subida em produção (fora deste PR, vai no corpo do PR para o gerente):**
1. Painel (`krohnos-privado`): `/auth/sessao` devolve `X-Kronos-Usuario` no 200; Traefik: `authResponseHeaders: [X-Kronos-Usuario]` no forwardAuth de `/escritorio/`.
2. Só depois: `escritorio.service` com `ESCRITORIO_MODO=humano`, `ESCRITORIO_PESSOAS`, `ESCRITORIO_JITSI_PREFIXO` no `.env` (sem `ESCRITORIO_IDENTIDADE_TESTE`). Antes do passo 1, o Traefik deixa passar um cabeçalho forjado pelo navegador, então não ligar o modo antes.
3. Conferir com sessão logada que a resposta de `/escritorio/` não traz `Permissions-Policy` bloqueando `camera`/`microphone` (sem sessão dá 401 e não mostra).
4. Print dos dois navegadores com vídeo, à mão.

## Riscos

- **Sem o cabeçalho do painel ninguém tem boneco.** É o que decide "no ar amanhã": a mudança é de outro repo e precisa entrar junto.
- A sala Jitsi é aberta (`ENABLE_AUTH=0`): a única barreira é o prefixo. Ele só vai a quem foi identificado; fixar `ESCRITORIO_JITSI_PREFIXO` no `.env` evita trocar de sala a cada restart.
- Typecheck não roda antes do PR; os pontos com mais chance de erro de tipo são o `declare` do `JitsiMeetExternalAPI` global e a prop nova do `OfficeCanvas`.
- A chamada decide pelo tile de **destino**: liga um instante antes de o boneco chegar e desliga ao clicar para longe.
- Mesma pessoa em duas abas: cada aba manda no próprio boneco e uma não vê o movimento da outra.
- Pessoa parada no tile da porta (área `null`) não entra em chamada com quem está dentro da sala; basta dar um passo.
- A cópia do `layout.json` fica no repo; se o designer mudar o mapa, é copiar de novo (nenhum código depende de coordenada, só dos rótulos `Lucas`, `Reunião`, `Bruno`).

## Fora deste PR

- e2e Playwright: precisa de `dist/` construído (build é checagem pesada) e o `launchStandalone` de `e2e/helpers/standalone.ts` não aceita env; o modo `ESCRITORIO_IDENTIDADE_TESTE` já deixa o caminho pronto.
- `scripts/gerar-layout-escritorio.mjs` fica como está: o mapa do modo humano vem pronto do designer.
- Chat, compartilhar tela, posição salva entre sessões, controle por toque (joystick), mais salas, volume por distância.
- Mudança no painel/Traefik e no systemd.
- Atualizar o mapa de arquivos do `CLAUDE.md` do repo.

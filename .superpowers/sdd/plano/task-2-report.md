# Task 2 relatório: prefixo /escritorio

## Feito
- `server/src/httpServer.ts`: opção `basePath`, `normalizeBasePath`, `stripBasePath`. Fastify `rewriteUrl` tira o prefixo antes do roteamento (HTTP e WS de uma vez: /escritorio/ws, /escritorio/api/health, estáticos, hooks). Hook onRequest redireciona `/escritorio` (e `/escritorio?x`) para `/escritorio/` com 301, mantendo a query (os assets são relativos).
- `server/src/server.ts`: repassa `basePath`. `server/src/cli.ts`: `--base-path <path>` ou env `PIXEL_AGENTS_BASE_PATH` (flag vence a env); a URL impressa inclui o prefixo; `parseArgs(argv, env)`.
- Sem flag nada muda (teste cobre `/`, `/api/health`, `/ws`).
- Web: `webview-ui/src/transport/webSocketPath.ts` deriva `/ws` do diretório de `location.pathname` (`/ws` na raiz, `/escritorio/ws` sob o prefixo); `transport/index.ts` usa.
- Vite `base: './'` confirmado; já existe `webview-ui/test/build-subpath.test.ts` cobrindo build em subcaminho. Não há `fetch('/...')` absoluto em webview-ui/src (browserMock usa `base`, só dev).
- Testes novos: `server/__tests__/httpServerBasePath.test.ts` (5), `webview-ui/test/webSocketPath.test.ts` (1).

## wsAuth atrás do proxy (nada enfraquecido)
- WS sem token conecta sempre, somente leitura, desde que Origin == Host (o Traefik preserva o Host por padrão, então o Origin do navegador bate). Já basta para o painel ver o escritório.
- Modo privilegiado (lançar agente, hooks, terminal) exige `?token=` E Host na allowlist. Para isso o serviço precisa de `--allowed-host <domínio do painel>` (flag já existe). Sem token no navegador (URL do painel sem token), o escritório fica somente leitura, que é o desejado.
- `--host 127.0.0.1` é o padrão; no contêiner, para o Traefik alcançar, será preciso `--host 0.0.0.0` (o CLI avisa sobre terminal). Recomendado `--no-terminal`.

## Verificação
- vitest server: httpServerBasePath + httpServerWs + cli = 38 passed, 8 skipped (skips pré-existentes, dependem do bundle). webview-ui: 1 passed. eslint nos arquivos tocados limpo. Checagem de tipos não rodada (guarda de CPU).

## Preocupações
- O registro multi-servidor (`sameStandaloneAccess`) não considera `basePath`: um standalone já rodando sem prefixo seria reutilizado por outro com prefixo. Irrelevante num contêiner único.
- Requisições fora do prefixo continuam servidas (hooks locais via 127.0.0.1:porta seguem funcionando).

## Correções da revisão
1. terminalClient.ts: URL do terminal agora usa `pageRelativePath` (webSocketPath.ts), vira `/escritorio/terminal/<id>` sob o prefixo; teste incluso.
2. README.md: seção "Escritório BRK13" (flags, deploy atrás do Traefik: --host, --allowed-host, --no-terminal). Resto do README e crédito intactos.
3. Redirect agora 302 e só para GET/HEAD; teste ajustado.
Testes: server 38 passed/8 skipped; webview webSocketPath 2 passed; eslint limpo.

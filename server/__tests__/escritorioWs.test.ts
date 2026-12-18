import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { lerConfigEscritorio, WS_CLOSE_SEM_IDENTIDADE } from '../src/escritorio/config.js';
import type { AgentState } from '../src/types.js';

// HOME isolado: o servidor grava ~/.pixel-agents/{server.json,servers/}.
let tmpBase: string;

vi.mock('os', async () => {
  const actual = await vi.importActual<typeof import('os')>('os');
  return { ...actual, homedir: () => tmpBase };
});

const { PixelAgentsServer } = await import('../src/server.js');
const { AgentStateStore } = await import('../src/agentStateStore.js');

/** Folga depois do handshake para um fechamento do servidor chegar (o portão é síncrono). */
const SETTLE_MS = 750;

interface Conexao {
  accepted: boolean;
  closeCode?: number;
  socket: WebSocket;
  /** Tudo que chegou desde o primeiro byte, inclusive antes de um fechamento. */
  msgs: Array<Record<string, unknown>>;
}

function connectTo(url: string, headers: Record<string, string> = {}): Promise<Conexao> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, { headers });
    const msgs: Array<Record<string, unknown>> = [];
    let closeCode: number | undefined;
    const failTimer = setTimeout(() => {
      socket.terminate();
      reject(new Error('Timed out waiting for the handshake to settle'));
    }, 5_000);
    const settle = (): void => {
      clearTimeout(failTimer);
      resolve({ accepted: closeCode === undefined, closeCode, socket, msgs });
    };
    socket.on('message', (data: Buffer) => msgs.push(JSON.parse(data.toString())));
    socket.on('open', () => setTimeout(settle, SETTLE_MS));
    socket.on('close', (code: number) => {
      closeCode = code;
      settle();
    });
    socket.on('error', () => {
      /* um fechamento do servidor aparece como 'close' */
    });
  });
}

/** Espera a primeira mensagem (já chegada ou futura) que satisfaz `ok`; null no tempo. */
async function esperar(
  c: Conexao,
  ok: (m: Record<string, unknown>) => boolean,
  ms = 2_000,
): Promise<Record<string, unknown> | null> {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const achou = c.msgs.find(ok);
    if (achou) return achou;
    await new Promise((r) => setTimeout(r, 20));
  }
  return null;
}

const cfg = () =>
  lerConfigEscritorio({
    ESCRITORIO_MODO: 'humano',
    ESCRITORIO_PESSOAS: 'b@x.test=Bruno:Bruno,l@x.test=Lucas:Lucas',
    ESCRITORIO_MEET_URL: 'https://meet.google.com/abc-defg-hij',
  })!;

describe('escritório online: /ws/presenca e /ws no modo humano', () => {
  let server: InstanceType<typeof PixelAgentsServer>;
  let store: InstanceType<typeof AgentStateStore>;
  const conexoes: Conexao[] = [];

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-escritorio-ws-'));
    fs.mkdirSync(path.join(tmpBase, '.pixel-agents'), { recursive: true });
    server = new PixelAgentsServer();
    store = new AgentStateStore();
  });

  afterEach(() => {
    for (const c of conexoes) c.socket.terminate();
    conexoes.length = 0;
    server?.stop();
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  async function subir(escritorio = cfg()): Promise<number> {
    return (await server.start({ embedded: false, store, escritorio })).port;
  }

  async function abrir(port: number, rota: string, headers: Record<string, string> = {}) {
    const c = await connectTo(`ws://127.0.0.1:${port.toString()}${rota}`, headers);
    conexoes.push(c);
    return c;
  }

  const bruno = { 'x-kronos-usuario': 'b@x.test' };
  const lucas = { 'x-kronos-usuario': 'L@x.test' };

  it('com o cabeçalho: recebe ola com a pessoa e o link do Meet', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws/presenca', bruno);
    expect(c.accepted).toBe(true);
    expect(c.msgs[0]).toEqual({
      type: 'ola',
      eu: { n: 0, nome: 'Bruno', sala: 'Bruno', boneco: 0 },
      meet: 'https://meet.google.com/abc-defg-hij',
    });
    expect(c.msgs[1]).toEqual({ type: 'pessoas', pessoas: [] });
  });

  it('sem cabeçalho: fecha com 4401 sem mandar nada', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws/presenca');
    expect(c.accepted).toBe(false);
    expect(c.closeCode).toBe(WS_CLOSE_SEM_IDENTIDADE);
    expect(c.msgs).toEqual([]);
  });

  it('e-mail fora do mapa: fecha com 4401 sem mandar nada', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws/presenca', { 'x-kronos-usuario': 'z@x.test' });
    expect(c.closeCode).toBe(WS_CLOSE_SEM_IDENTIDADE);
    expect(c.msgs).toEqual([]);
  });

  it('?pessoa= sem ESCRITORIO_IDENTIDADE_TESTE: fecha com 4401', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws/presenca?pessoa=b@x.test');
    expect(c.closeCode).toBe(WS_CLOSE_SEM_IDENTIDADE);
    expect(c.msgs).toEqual([]);
  });

  it('origem de outro site: recusada', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws/presenca', { ...bruno, Origin: 'http://evil.example' });
    expect(c.accepted).toBe(false);
    expect(c.msgs).toEqual([]);
  });

  it('mover de um chega ao outro; lixo não derruba; fechar tira do retrato', async () => {
    const port = await subir();
    const b = await abrir(port, '/ws/presenca', bruno);
    const l = await abrir(port, '/ws/presenca', lucas);

    b.socket.send('isto não é json');
    b.socket.send('null');
    b.socket.send(JSON.stringify({ type: 'mover', col: 'x', row: 7 }));
    b.socket.send(JSON.stringify({ type: 'mover', col: 23, row: 7 }));

    const comBruno = await esperar(l, (m) =>
      ((m.pessoas as Array<{ n: number }> | undefined) ?? []).some((p) => p.n === 0),
    );
    expect(comBruno).toEqual({
      type: 'pessoas',
      pessoas: [{ n: 0, nome: 'Bruno', sala: 'Bruno', boneco: 0, col: 23, row: 7 }],
    });
    expect(b.socket.readyState).toBe(WebSocket.OPEN);

    const antes = l.msgs.length;
    b.socket.close();
    const depois = await esperar(l, (m) => l.msgs.indexOf(m) >= antes);
    expect(depois).toEqual({ type: 'pessoas', pessoas: [] });
  });

  it('modo humano: /ws não anuncia agente criado depois', async () => {
    const port = await subir();
    const c = await abrir(port, '/ws');
    c.socket.send(JSON.stringify({ type: 'webviewReady' }));
    const existentes = await esperar(c, (m) => m.type === 'existingAgents');
    expect(existentes?.agents).toEqual([]);

    store.set(1, { id: 1 } as AgentState);
    await new Promise((r) => setTimeout(r, 500));
    expect(c.msgs.find((m) => m.type === 'agentCreated')).toBeUndefined();
  });

  it('sem a opção escritorio: /ws/presenca não existe e /ws anuncia agente', async () => {
    const port = (await server.start({ embedded: false, store })).port;
    const p = await abrir(port, '/ws/presenca', bruno);
    expect(p.accepted).toBe(false);
    expect(p.msgs).toEqual([]);

    const c = await abrir(port, '/ws');
    store.set(1, { id: 1 } as AgentState);
    expect(await esperar(c, (m) => m.type === 'agentCreated')).not.toBeNull();
  });

  it('/equipe.json: serve a ala B com escritorio; sem a opção não é JSON de equipe', async () => {
    const arq = path.join(tmpBase, 'equipe.json');
    fs.writeFileSync(
      arq,
      JSON.stringify({ em: new Date().toISOString(), agentes: [{ id: 'a', nome: 'Alfa', estado: 'esperando' }] }),
    );
    const c = lerConfigEscritorio({
      ESCRITORIO_MODO: 'humano',
      ESCRITORIO_EQUIPE_B: 'a',
      ESCRITORIO_EQUIPE_ARQUIVO: arq,
    })!;
    const port = await subir(c);
    const r = await fetch(`http://127.0.0.1:${port.toString()}/equipe.json`);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toEqual({
      equipe: [{ estacao: 'B01', id: 'a', nome: 'Alfa', estado: 'esperando' }],
    });

    server.stop();
    server = new PixelAgentsServer();
    const p2 = (await server.start({ embedded: false, store })).port;
    const r2 = await fetch(`http://127.0.0.1:${p2.toString()}/equipe.json`);
    expect(await r2.text()).not.toContain('"equipe"');
  });
});

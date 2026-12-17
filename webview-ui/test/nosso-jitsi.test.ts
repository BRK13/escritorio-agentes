import { describe, expect, it, vi } from 'vitest';

import { type ApiJitsi, Chamada, type FabricaJitsi } from '../src/nosso/presenca/jitsi.js';

type Ouvinte = (p: { muted: boolean }) => void;

function falsa() {
  const apis: Array<ApiJitsi & { ouvintes: Record<string, Ouvinte> }> = [];
  const pendentes: Array<{ resolver: () => void; rejeitar: (e: Error) => void }> = [];
  let manual = false;
  const fabrica = vi.fn<FabricaJitsi>(() => {
    const ouvintes: Record<string, Ouvinte> = {};
    const api = {
      ouvintes,
      executeCommand: vi.fn(),
      addListener: vi.fn((ev: string, f: Ouvinte) => {
        ouvintes[ev] = f;
      }),
      dispose: vi.fn(),
    };
    apis.push(api);
    if (!manual) return Promise.resolve(api);
    return new Promise<ApiJitsi>((res, rej) =>
      pendentes.push({ resolver: () => res(api), rejeitar: rej }),
    );
  });
  return {
    fabrica,
    apis,
    pendentes,
    segurar: () => {
      manual = true;
    },
  };
}

describe('Chamada', () => {
  it('entra uma vez por sala e passa a preferência', async () => {
    const f = falsa();
    const c = new Chamada(f.fabrica, () => {});
    await c.sincronizar('a', 'Bruno', null);
    await c.sincronizar('a', 'Bruno', null);
    expect(f.fabrica).toHaveBeenCalledTimes(1);
    expect(f.fabrica.mock.calls[0][0]).toMatchObject({
      sala: 'a',
      nome: 'Bruno',
      mic: true,
      video: true,
    });
    expect(c.sala).toBe('a');
  });

  it('longe (null) descarta a chamada', async () => {
    const f = falsa();
    const c = new Chamada(f.fabrica, () => {});
    await c.sincronizar('a', 'Bruno', null);
    await c.sincronizar(null, 'Bruno', null);
    expect(f.apis[0].dispose).toHaveBeenCalledTimes(1);
    expect(c.sala).toBeNull();
  });

  it('troca de sala descarta a antiga e cria a nova', async () => {
    const f = falsa();
    const c = new Chamada(f.fabrica, () => {});
    await c.sincronizar('a', 'Bruno', null);
    await c.sincronizar('b', 'Bruno', null);
    expect(f.apis[0].dispose).toHaveBeenCalledTimes(1);
    expect(f.fabrica).toHaveBeenCalledTimes(2);
    expect(f.fabrica.mock.calls[1][0].sala).toBe('b');
    expect(f.apis[1].dispose).not.toHaveBeenCalled();
    expect(c.sala).toBe('b');
  });

  it('toggle fora da chamada guarda e aplica ao entrar', async () => {
    const f = falsa();
    const aoMudar = vi.fn();
    const c = new Chamada(f.fabrica, aoMudar);
    c.alternarMic();
    expect(c.mic).toBe(false);
    expect(aoMudar).toHaveBeenCalledTimes(1);
    c.alternarVideo();
    expect(c.video).toBe(false);
    await c.sincronizar('a', 'Bruno', null);
    expect(f.fabrica.mock.calls[0][0]).toMatchObject({ mic: false, video: false });
  });

  it('toggle em chamada manda o comando e o estado vem do evento', async () => {
    const f = falsa();
    const aoMudar = vi.fn();
    const c = new Chamada(f.fabrica, aoMudar);
    await c.sincronizar('a', 'Bruno', null);
    aoMudar.mockClear();
    c.alternarMic();
    expect(f.apis[0].executeCommand).toHaveBeenCalledWith('toggleAudio');
    expect(c.mic).toBe(true);
    f.apis[0].ouvintes['audioMuteStatusChanged']({ muted: true });
    expect(c.mic).toBe(false);
    expect(aoMudar).toHaveBeenCalledTimes(1);
    c.alternarVideo();
    expect(f.apis[0].executeCommand).toHaveBeenCalledWith('toggleVideo');
    expect(c.video).toBe(true);
    f.apis[0].ouvintes['videoMuteStatusChanged']({ muted: true });
    expect(c.video).toBe(false);
  });

  it('corrida: saiu antes da fábrica resolver => api descartada', async () => {
    const f = falsa();
    f.segurar();
    const c = new Chamada(f.fabrica, () => {});
    const entrando = c.sincronizar('a', 'Bruno', null);
    await c.sincronizar(null, 'Bruno', null);
    f.pendentes[0].resolver();
    await entrando;
    expect(f.apis[0].dispose).toHaveBeenCalledTimes(1);
    expect(c.sala).toBeNull();
  });

  it('corrida: trocou de sala enquanto a primeira carregava => só a última fica', async () => {
    const f = falsa();
    f.segurar();
    const c = new Chamada(f.fabrica, () => {});
    const a = c.sincronizar('a', 'Bruno', null);
    const b = c.sincronizar('b', 'Bruno', null);
    f.pendentes[1].resolver();
    await b;
    f.pendentes[0].resolver();
    await a;
    expect(f.apis[0].dispose).toHaveBeenCalledTimes(1);
    expect(f.apis[1].dispose).not.toHaveBeenCalled();
    expect(c.sala).toBe('b');
  });

  it('fábrica rejeita: sem exceção, sala null, tenta de novo depois', async () => {
    const f = falsa();
    f.segurar();
    const c = new Chamada(f.fabrica, () => {});
    const entrando = c.sincronizar('a', 'Bruno', null);
    f.pendentes[0].rejeitar(new Error('bloqueado'));
    await expect(entrando).resolves.toBeUndefined();
    expect(c.sala).toBeNull();
    const de_novo = c.sincronizar('a', 'Bruno', null);
    f.pendentes[1].resolver();
    await de_novo;
    expect(f.fabrica).toHaveBeenCalledTimes(2);
    expect(c.sala).toBe('a');
  });
});

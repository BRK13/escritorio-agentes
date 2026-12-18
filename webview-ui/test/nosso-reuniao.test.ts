/// <reference lib="dom" /> // o teste importa reuniao.ts (usa window) no projeto node, que não tem a lib DOM

import { describe, expect, it, vi } from 'vitest';

import { Reuniao } from '../src/nosso/presenca/reuniao.js';

const URL_MEET = 'https://meet.google.com/abc-defg-hij';

function montar(bloqueado = false) {
  const janela = { closed: false, focus: vi.fn() };
  const abrir = vi.fn(() => (bloqueado ? null : (janela as unknown as Window)));
  return { r: new Reuniao(abrir), abrir, janela };
}

describe('reunião no Meet', () => {
  it('chegar perto abre o Meet numa aba nomeada, uma vez só', () => {
    const { r, abrir } = montar();
    r.sincronizar(false, URL_MEET);
    expect(abrir).not.toHaveBeenCalled();
    r.sincronizar(true, URL_MEET);
    r.sincronizar(true, URL_MEET);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith(URL_MEET, 'escritorio-meet');
    expect(r.aberta).toBe(true);
  });

  it('sair e voltar com a aba aberta não reabre (recarregar derrubaria a chamada)', () => {
    const { r, abrir } = montar();
    r.sincronizar(true, URL_MEET);
    r.sincronizar(false, URL_MEET);
    r.sincronizar(true, URL_MEET);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('aba fechada: voltar perto abre de novo', () => {
    const { r, abrir, janela } = montar();
    r.sincronizar(true, URL_MEET);
    janela.closed = true;
    expect(r.aberta).toBe(false);
    r.sincronizar(false, URL_MEET);
    r.sincronizar(true, URL_MEET);
    expect(abrir).toHaveBeenCalledTimes(2);
  });

  it('sem link configurado não abre nada', () => {
    const { r, abrir } = montar();
    r.sincronizar(true, '');
    expect(abrir).not.toHaveBeenCalled();
  });

  it('bloqueado pelo navegador: fica fechada e o botão abre', () => {
    const { r, abrir } = montar(true);
    r.sincronizar(true, URL_MEET);
    expect(r.aberta).toBe(false);
    r.entrar(URL_MEET);
    expect(abrir).toHaveBeenCalledTimes(2);
  });

  it('botão com a aba aberta só traz a aba para a frente', () => {
    const { r, abrir, janela } = montar();
    r.entrar(URL_MEET);
    r.entrar(URL_MEET);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(janela.focus).toHaveBeenCalledTimes(1);
  });
});

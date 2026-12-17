import { describe, expect, it } from 'vitest';

import { Presenca } from '../src/escritorio/presenca.js';

const B = { n: 0, nome: 'Bruno', sala: 'Bruno' };
const L = { n: 1, nome: 'Lucas', sala: 'Lucas' };

function caixa() {
  const msgs: Array<Record<string, unknown>> = [];
  return { msgs, enviar: (m: Record<string, unknown>) => msgs.push(m) };
}

describe('Presenca', () => {
  it('quem entra recebe o retrato; sem posição ninguém aparece', () => {
    const p = new Presenca();
    const b = caixa();
    p.entrar(B, b.enviar);
    expect(b.msgs).toEqual([{ type: 'pessoas', pessoas: [] }]);
  });

  it('mover espalha a todos', () => {
    const p = new Presenca();
    const b = caixa();
    const l = caixa();
    p.entrar(B, b.enviar);
    p.entrar(L, l.enviar);
    p.mover(0, 23, 7);
    const esperado = { type: 'pessoas', pessoas: [{ ...B, col: 23, row: 7 }] };
    expect(b.msgs.at(-1)).toEqual(esperado);
    expect(l.msgs.at(-1)).toEqual(esperado);
  });

  it('retrato ordenado por n', () => {
    const p = new Presenca();
    p.entrar(L, () => {});
    p.entrar(B, () => {});
    p.mover(1, 2, 2);
    p.mover(0, 1, 1);
    expect(p.snapshot().map((x) => x.n)).toEqual([0, 1]);
  });

  it('mover com lixo é ignorado', () => {
    const p = new Presenca();
    const b = caixa();
    p.entrar(B, b.enviar);
    p.mover(0, 1, 1);
    const antes = b.msgs.length;
    const retrato = p.snapshot();
    for (const [col, row] of [
      ['3', 1],
      [-1, 1],
      [2.5, 1],
      [9999, 1],
      [undefined, 1],
      [1, undefined],
    ]) {
      p.mover(0, col, row);
    }
    p.mover(0, 1, 1); // mesma posição: nada mudou
    expect(b.msgs.length).toBe(antes);
    expect(p.snapshot()).toEqual(retrato);
  });

  it('duas abas: fechar uma mantém; fechar a última remove e avisa', () => {
    const p = new Presenca();
    const aba1 = caixa();
    const aba2 = caixa();
    const l = caixa();
    const sair1 = p.entrar(B, aba1.enviar);
    const sair2 = p.entrar(B, aba2.enviar);
    p.entrar(L, l.enviar);
    p.mover(0, 3, 4);
    const antes = l.msgs.length;
    sair1();
    expect(p.snapshot()).toEqual([{ ...B, col: 3, row: 4 }]);
    expect(l.msgs.length).toBe(antes);
    sair2();
    expect(p.snapshot()).toEqual([]);
    expect(l.msgs.at(-1)).toEqual({ type: 'pessoas', pessoas: [] });
  });

  it('mover de quem não entrou é ignorado', () => {
    const p = new Presenca();
    const b = caixa();
    p.entrar(B, b.enviar);
    p.mover(1, 5, 5);
    expect(b.msgs.length).toBe(1);
    expect(p.snapshot()).toEqual([]);
  });
});

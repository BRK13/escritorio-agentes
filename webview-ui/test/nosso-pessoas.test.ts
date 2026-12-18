import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sincronizar } from '../src/nosso/aliados.js';
import { assinarModo, getModo, ignorarNoModoHumano, setModo } from '../src/nosso/presenca/modo.js';
import {
  aplicarPessoas,
  chegada,
  deltaDaTecla,
  idPessoa,
  varrerAgentes,
} from '../src/nosso/presenca/pessoas.js';
import type { Pessoa } from '../src/nosso/presenca/tipos.js';
import { OfficeState } from '../src/office/engine/officeState.js';
import { getLoadedCharacterCount } from '../src/office/sprites/spriteData.js';
import type { OfficeLayout } from '../src/office/types.js';

const layout = JSON.parse(
  readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf8'),
) as OfficeLayout;

const pe = (n: number, col: number, row: number): Pessoa => ({
  n,
  nome: n === 0 ? 'Bruno' : 'Lucas',
  sala: n === 0 ? 'Bruno' : 'Lucas',
  col,
  row,
});

let os: OfficeState;
beforeEach(() => {
  os = new OfficeState(structuredClone(layout));
});
afterEach(() => setModo('pendente'));

describe('nosso/presenca/pessoas', () => {
  it('modo começa pendente e avisa quem assina', () => {
    expect(getModo()).toBe('pendente');
    let avisos = 0;
    const sair = assinarModo(() => avisos++);
    setModo('humano');
    sair();
    setModo('agentes');
    expect([getModo(), avisos]).toEqual(['agentes', 1]);
  });

  it('modo humano: zero bonecos de agente', () => {
    setModo('humano');
    sincronizar(os, []);
    expect(os.characters.size).toBe(0);
    expect(ignorarNoModoHumano('existingAgents')).toBe(true);
    expect(ignorarNoModoHumano('agentCreated')).toBe(true);
    expect(ignorarNoModoHumano('subagentToolStart')).toBe(true);
    expect(ignorarNoModoHumano('layoutLoaded')).toBe(false);
  });

  it('modo agentes sem ocupante: nenhum boneco (sai o Chefe)', () => {
    setModo('agentes');
    sincronizar(os, []);
    expect(os.characters.size).toBe(0);
  });

  it('varrerAgentes tira agente e deixa pessoa e estação', () => {
    os.addAgent(1);
    os.addAgent(-3);
    os.addAgent(-13);
    aplicarPessoas(os, [pe(0, 23, 7)], null);
    varrerAgentes(os);
    expect([...os.characters.keys()].sort()).toEqual([-13, -3, idPessoa(0)].sort());
  });

  it('pessoa entra no tile certo, com nome, sem assento', () => {
    aplicarPessoas(os, [pe(1, 5, 7)], null);
    const ch = os.characters.get(idPessoa(1))!;
    expect([ch.tileCol, ch.tileRow, ch.seatId, ch.directoryName, ch.ehPessoa]).toEqual([
      5,
      7,
      null,
      'Lucas',
      true,
    ]);
    expect([...os.seats.values()].some((s) => s.assigned)).toBe(false);
  });

  it('boneco escolhido manda no personagem; sem escolha vale o n', () => {
    aplicarPessoas(os, [{ ...pe(1, 5, 7), boneco: 2 }, pe(0, 23, 7)], null);
    const qtd = Math.max(1, getLoadedCharacterCount());
    expect(os.characters.get(idPessoa(1))!.palette).toBe(2 % qtd);
    expect(os.characters.get(idPessoa(0))!.palette).toBe(0);
  });

  it('pessoa remota anda até o novo destino e nunca vagueia', () => {
    aplicarPessoas(os, [pe(1, 5, 7)], null);
    aplicarPessoas(os, [pe(1, 7, 7)], null);
    for (let i = 0; i < 600; i++) os.update(0.1); // 60 s: chega e fica
    const ch = os.characters.get(idPessoa(1))!;
    expect([ch.tileCol, ch.tileRow]).toEqual([7, 7]);
  });

  it('quem saiu do retrato some; o meu boneco não é movido pelo retrato', () => {
    aplicarPessoas(os, [pe(0, 23, 7), pe(1, 5, 7)], 0);
    aplicarPessoas(os, [pe(0, 21, 5)], 0);
    expect(os.characters.has(idPessoa(1))).toBe(false);
    const eu = os.characters.get(idPessoa(0))!;
    expect([eu.tileCol, eu.tileRow, eu.path.length]).toEqual([23, 7, 0]);
  });

  it('chegada: tile livre dentro da área pedida', () => {
    const t = chegada(os, 'bruno')!;
    const l = os.getLayout();
    expect(l.areaTiles![t.row * l.cols + t.col]).toBe('Bruno');
    expect(os.walkableTiles).toContainEqual(t);
    const r = chegada(os, 'reuniao')!;
    expect(l.areaTiles![r.row * l.cols + r.col]).toBe('Reunião');
  });

  it('chegada: área inexistente cai em qualquer tile livre', () => {
    expect(os.walkableTiles).toContainEqual(chegada(os, 'cozinha'));
  });

  it('deltaDaTecla', () => {
    expect(deltaDaTecla('ArrowUp')).toEqual({ dc: 0, dr: -1 });
    expect(deltaDaTecla('d')).toEqual({ dc: 1, dr: 0 });
    expect(deltaDaTecla('S')).toEqual({ dc: 0, dr: 1 });
    expect(deltaDaTecla('Enter')).toBeNull();
  });
});

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { areaEm, chave, grupoReuniao } from '../src/nosso/presenca/proximidade.js';
import type { Mapa, Pessoa } from '../src/nosso/presenca/tipos.js';

const mapa: Mapa = JSON.parse(
  readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf-8'),
);
const p = (n: number, col: number, row: number): Pessoa => ({ n, nome: 'x', sala: 'x', col, row });

describe('proximidade', () => {
  it('chave tira acento', () => expect(chave('Reunião')).toBe('reuniao'));

  it('áreas do layout', () => {
    expect(areaEm(mapa, 5, 7)).toBe('lucas');
    expect(areaEm(mapa, 11, 7)).toBe('reuniao');
    expect(areaEm(mapa, 23, 7)).toBe('bruno');
    expect(areaEm(mapa, 9, 7)).toBeNull(); // porta
  });

  it('cada um na sua sala: sem reunião', () =>
    expect(grupoReuniao(0, [p(0, 23, 7), p(1, 5, 7)], mapa)).toBeNull());

  it('os dois na Reunião, em pontas opostas: sala reuniao', () => {
    const ps = [p(0, 11, 7), p(1, 17, 7)];
    expect(grupoReuniao(0, ps, mapa)).toBe('reuniao');
    expect(grupoReuniao(1, ps, mapa)).toBe('reuniao');
  });

  it('sozinho na Reunião: entra', () =>
    expect(grupoReuniao(0, [p(0, 11, 7), p(1, 5, 7)], mapa)).toBe('reuniao'));

  it('perto na mesma sala: par ordenado, igual para os dois', () => {
    const ps = [p(1, 5, 7), p(0, 7, 7)];
    expect(grupoReuniao(0, ps, mapa)).toBe('0-1');
    expect(grupoReuniao(1, ps, mapa)).toBe('0-1');
  });

  it('longe na mesma sala: sai', () =>
    expect(grupoReuniao(0, [p(0, 1, 2), p(1, 8, 11)], mapa)).toBeNull());

  it('colados com parede no meio: quem está fora da Reunião fica sem reunião', () =>
    expect(grupoReuniao(1, [p(1, 8, 4), p(0, 10, 4)], mapa)).toBeNull());

  it('cadeia A-B-C vira um grupo só', () => {
    const ps = [p(0, 2, 7), p(1, 5, 7), p(2, 8, 7)];
    for (const n of [0, 1, 2]) expect(grupoReuniao(n, ps, mapa)).toBe('0-1-2');
  });

  it('eu fora do retrato: null', () => expect(grupoReuniao(9, [p(0, 5, 7)], mapa)).toBeNull());
});

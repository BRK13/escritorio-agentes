import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';

import { Direction } from '../src/office/types.js';
import {
  ESTACOES,
  idDaEstacao,
  IDS_EQUIPE,
  nomeCurto,
  ocupantes,
} from '../src/nosso/estacoes.js';
import { buildDynamicCatalog } from '../src/office/layout/furnitureCatalog.js';
import { OfficeState } from '../src/office/engine/officeState.js';
import type { OfficeLayout } from '../src/office/types.js';

const layout = JSON.parse(
  readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf8'),
) as OfficeLayout;

// Catálogo mínimo: cadeira, 11 mesas e monitor (mesmos tamanhos dos manifest.json).
beforeAll(() => {
  const peca = (id: string, category: string, w: number, extra = {}) => ({
    id, label: id, category, width: w * 16, height: w * 16, footprintW: w, footprintH: w, isDesk: category === 'desks', ...extra,
  });
  const catalog = [
    peca('CUSHIONED_CHAIR_FRONT', 'chairs', 1, { orientation: 'front' }),
    peca('TEAM_DISPLAY', 'electronics', 2, { canPlaceOnSurfaces: true, backgroundTiles: 1 }),
    ...Array.from({ length: 11 }, (_, i) => peca('TEAM_DESK_' + String(i + 1).padStart(2, '0'), 'desks', 2)),
  ];
  buildDynamicCatalog({ catalog, sprites: Object.fromEntries(catalog.map((c) => [c.id, [['#fff']]])) });
});

const agora = new Date('2026-12-18T12:00:00Z');
const em = agora.toISOString();

describe('nosso/estacoes', () => {
  it('tem 22 estações com paleta 1 a 4', () => {
    expect(ESTACOES).toHaveLength(22);
    for (const e of ESTACOES) expect([1, 2, 3, 4]).toContain(e.paleta);
    expect(ESTACOES[0]).toEqual({ chave: 'A01', ala: 'A', paleta: 2 });
    expect(ESTACOES[21]).toEqual({ chave: 'B11', ala: 'B', paleta: 1 });
    expect(IDS_EQUIPE).toHaveLength(22);
    expect(ESTACOES.some((e) => /sala-/.test(e.chave))).toBe(false);
    expect(idDaEstacao('A01')).toBe(-1);
    expect(idDaEstacao('B11')).toBe(-22);
    expect(idDaEstacao('Z99')).toBe(0);
  });

  it('cada estação existe no layout: cadeira DOWN, monitor e mesa abaixo', () => {
    const os = new OfficeState(structuredClone(layout));
    for (const { chave } of ESTACOES) {
      const seat = os.seats.get('agent-' + chave);
      expect(seat?.facingDir).toBe(Direction.DOWN);
      expect(os.seatWorkstations.get('agent-' + chave)).toBe('pc-' + chave);
      const cadeira = layout.furniture.find((f) => f.uid === 'agent-' + chave)!;
      const mesa = layout.furniture.find((f) => f.uid === 'desk-' + chave);
      expect(mesa?.row).toBe(cadeira.row + 1);
    }
  });

  it('ala A: nome da lista ocupa a mesa do índice', () => {
    const r = ocupantes([{ agente: 'Hermes', estado: 'trabalhando', em }], null, agora);
    expect(r).toHaveLength(1);
    expect(r[0].estacao.chave).toBe('A03');
    expect(r[0].id).toBe(-3);
    expect(r[0].estado).toBe('trabalhando');
    expect(ocupantes([{ agente: 'Zeus', estado: 'parado', em }], null, agora)).toEqual([]);
  });

  it('ala B: valida a lista do server', () => {
    expect(ocupantes([], undefined, agora)).toEqual([]);
    expect(ocupantes([], { equipe: 'x' }, agora)).toEqual([]);
    const m = (estacao: string, estado: string) => ({ estacao, id: 'x', nome: 'Inanna', estado });
    const r = ocupantes([], { equipe: [m('B02', 'esperando')] }, agora);
    expect(r[0].estacao.chave).toBe('B02');
    expect(r[0].id).toBe(-13);
    expect(r[0].estado).toBe('esperando');
    expect(ocupantes([], { equipe: [m('A01', 'trabalhando'), m('B12', 'trabalhando')] }, agora)).toEqual([]);
    expect(ocupantes([], { equipe: [m('B01', 'dormindo')] }, agora)[0].estado).toBe('parado');
  });

  it('Hermes continua em A03 quando Atlas sai', () => {
    const h = { agente: 'Hermes', estado: 'parado', em };
    const antes = ocupantes([{ agente: 'Atlas', estado: 'parado', em }, h], null, agora);
    const depois = ocupantes([h], null, agora);
    expect(antes.find((o) => o.nome === 'Hermes')?.id).toBe(depois[0].id);
    expect(depois[0].estacao.chave).toBe('A03');
  });

  it('nomeCurto', () => {
    expect(nomeCurto('Utu')).toBe('Utu');
    const n = nomeCurto('Enheduanna');
    expect(n.length).toBeLessThanOrEqual(9);
    expect(n.endsWith('.')).toBe(true);
    expect(nomeCurto('')).toBe('');
  });
});

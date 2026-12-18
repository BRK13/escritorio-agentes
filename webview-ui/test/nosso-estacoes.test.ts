import { readFileSync } from 'node:fs';

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { sincronizar } from '../src/nosso/aliados.js';
import {
  ajustePlaca,
  ESTACOES,
  idDaEstacao,
  IDS_EQUIPE,
  nomeCurto,
  ocupantes,
  placaPx,
} from '../src/nosso/estacoes.js';
import { setModo } from '../src/nosso/presenca/modo.js';
import { OfficeState } from '../src/office/engine/officeState.js';
import { buildDynamicCatalog } from '../src/office/layout/furnitureCatalog.js';
import { CharacterState, Direction, type OfficeLayout } from '../src/office/types.js';

const layout = JSON.parse(
  readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf8'),
) as OfficeLayout;

// Catálogo mínimo: cadeira, 11 mesas e monitor (mesmos tamanhos dos manifest.json).
beforeAll(() => {
  const peca = (id: string, category: string, w: number, extra = {}) => ({
    id,
    label: id,
    category,
    width: w * 16,
    height: w * 16,
    footprintW: w,
    footprintH: w,
    isDesk: category === 'desks',
    ...extra,
  });
  const catalog = [
    peca('CUSHIONED_CHAIR_FRONT', 'chairs', 1, { orientation: 'front' }),
    peca('TEAM_DISPLAY', 'electronics', 2, { canPlaceOnSurfaces: true, backgroundTiles: 1 }),
    ...Array.from({ length: 11 }, (_, i) =>
      peca('TEAM_DESK_' + String(i + 1).padStart(2, '0'), 'desks', 2),
    ),
  ];
  buildDynamicCatalog({
    catalog,
    sprites: Object.fromEntries(catalog.map((c) => [c.id, [['#fff']]])),
  });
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
    expect(
      ocupantes([], { equipe: [m('A01', 'trabalhando'), m('B12', 'trabalhando')] }, agora),
    ).toEqual([]);
    expect(ocupantes([], { equipe: [m('B01', 'dormindo')] }, agora)[0].estado).toBe('parado');
  });

  it('Hermes continua em A03 quando Atlas sai', () => {
    const h = { agente: 'Hermes', estado: 'parado', em };
    const antes = ocupantes([{ agente: 'Atlas', estado: 'parado', em }, h], null, agora);
    const depois = ocupantes([h], null, agora);
    expect(antes.find((o) => o.nome === 'Hermes')?.id).toBe(depois[0].id);
    expect(depois[0].estacao.chave).toBe('A03');
  });

  it('placaPx: 28 x 7 a partir de (2, 18) da mesa', () => {
    expect(placaPx(layout, 'A01')).toEqual({ x: 1 * 16 + 2, y: 16 * 16 + 18, w: 28, h: 7 });
    expect(placaPx(layout, 'B11')).toEqual({ x: 23 * 16 + 2, y: 26 * 16 + 18, w: 28, h: 7 });
    expect(placaPx(layout, 'Z99')).toBeNull();
  });

  it('ajustePlaca: cabe em 26 px de mapa sem cortar letra', () => {
    const medir = (t: string) => t.length * 3.5; // 3,5 px por letra na fonte 6
    expect(ajustePlaca('Utu', medir)).toEqual({ texto: 'Utu', fonte: 6 });
    const longo = ajustePlaca('Enheduanna', medir); // 35 px na fonte 6
    expect(longo.texto).toBe('Enheduanna');
    expect(longo.fonte).toBeLessThan(6);
    expect(longo.fonte).toBeGreaterThanOrEqual(4);
    expect((medir(longo.texto) * longo.fonte) / 6).toBeLessThanOrEqual(26);
    const extremo = ajustePlaca('Muito comprido demais', medir);
    expect(extremo.fonte).toBe(4);
    expect(extremo.texto.endsWith('…')).toBe(true);
    expect((medir(extremo.texto) * 4) / 6).toBeLessThanOrEqual(26);
  });

  it('primeiro sub-agente não usa id de estação', () => {
    const os = new OfficeState();
    os.addAgent(1);
    const sub = os.addSubagent(1, 't1');
    expect(sub).toBeLessThan(-22);
    expect(IDS_EQUIPE).not.toContain(sub);
  });

  it('nomeCurto', () => {
    expect(nomeCurto('Utu')).toBe('Utu');
    const n = nomeCurto('Enheduanna');
    expect(n.length).toBeLessThanOrEqual(9);
    expect(n.endsWith('.')).toBe(true);
    expect(nomeCurto('')).toBe('');
  });
});

describe('nosso/aliados sincronizar', () => {
  afterEach(() => setModo('pendente'));
  const hermes = (estado = 'trabalhando') => ({ agente: 'Hermes', estado, em });
  const b = (estado: string, nome = 'Inanna') => ({
    equipe: [{ estacao: 'B02', id: 'x', nome, estado }],
  });
  const novo = () => new OfficeState(structuredClone(layout));
  const semChefe = (os: OfficeState) => expect(os.characters.has(-100)).toBe(false);

  it('modo humano: senta Hermes em A03 e Inanna em B02', () => {
    setModo('humano');
    const os = novo();
    sincronizar(os, ocupantes([hermes()], b('esperando'), agora));
    expect([...os.characters.keys()].sort()).toEqual([-13, -3]);
    const h = os.characters.get(-3)!;
    const i = os.characters.get(-13)!;
    expect([h.seatId, h.palette, h.dir, h.isActive, h.directoryName]).toEqual([
      'agent-A03',
      1,
      Direction.DOWN,
      true,
      'Hermes',
    ]);
    expect([i.seatId, i.palette, i.dir, i.isActive, i.bubbleType]).toEqual([
      'agent-B02',
      4,
      Direction.DOWN,
      false,
      'permission',
    ]);
    semChefe(os);
  });

  it('modo pendente não cria; modo agentes cria igual', () => {
    const os = novo();
    sincronizar(os, ocupantes([hermes()], b('esperando'), agora));
    expect(os.characters.size).toBe(0);
    setModo('agentes');
    sincronizar(os, ocupantes([hermes()], b('esperando'), agora));
    expect([...os.characters.keys()].sort()).toEqual([-13, -3]);
    semChefe(os);
  });

  it('layout sem estações não cria nada; nunca senta em sala-16/sala-19', () => {
    setModo('humano');
    const vazio = new OfficeState();
    sincronizar(vazio, ocupantes([hermes()], b('parado'), agora));
    expect(vazio.characters.size).toBe(0);
    const os = novo();
    const todos = ocupantes(
      [hermes()],
      {
        equipe: Array.from({ length: 11 }, (_, k) => ({
          estacao: 'B' + String(k + 1).padStart(2, '0'),
          id: 'x',
          nome: 'N' + k,
          estado: 'parado',
        })),
      },
      agora,
    );
    sincronizar(os, todos);
    expect(os.characters.size).toBe(12);
    for (const ch of os.characters.values()) expect(ch.seatId).toMatch(/^agent-[AB]\d\d$/);
    semChefe(os);
  });

  it('sai da lista libera a cadeira; volta no mesmo assento', () => {
    setModo('humano');
    const os = novo();
    sincronizar(os, ocupantes([hermes()], null, agora));
    sincronizar(os, ocupantes([], null, agora));
    expect(os.characters.has(-3)).toBe(false);
    expect(os.seats.get('agent-A03')!.assigned).toBe(false);
    sincronizar(os, ocupantes([hermes()], null, agora));
    expect(os.characters.get(-3)!.seatId).toBe('agent-A03');
    expect(os.seats.get('agent-A03')!.assigned).toBe(true);
  });

  it('trocou o ocupante da estação: boneco recriado com o nome novo', () => {
    setModo('humano');
    const os = novo();
    sincronizar(os, ocupantes([], b('parado'), agora));
    sincronizar(os, ocupantes([], b('parado', 'Utu'), agora));
    expect(os.characters.get(-13)!.directoryName).toBe('Utu');
    expect(os.characters.get(-13)!.seatId).toBe('agent-B02');
  });

  it('parado não levanta', () => {
    setModo('humano');
    const os = novo();
    sincronizar(os, ocupantes([hermes('parado')], null, agora));
    for (let i = 0; i < 600; i++) os.update(1);
    const h = os.characters.get(-3)!;
    const seat = os.seats.get('agent-A03')!;
    expect([h.state, h.tileCol, h.tileRow]).toEqual([
      CharacterState.TYPE,
      seat.seatCol,
      seat.seatRow,
    ]);
  });

  it('trabalhando que vira parado não levanta; esperando que vira trabalhando limpa o balão', () => {
    setModo('humano');
    const os = novo();
    sincronizar(os, ocupantes([hermes()], b('esperando'), agora));
    sincronizar(os, ocupantes([hermes('parado')], b('trabalhando'), agora));
    for (let i = 0; i < 600; i++) os.update(1);
    expect(os.characters.get(-3)!.state).toBe(CharacterState.TYPE);
    const i = os.characters.get(-13)!;
    expect([i.bubbleType, i.isActive]).toEqual([null, true]);
  });
});

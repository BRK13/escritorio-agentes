import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

import { lerConfigEscritorio } from '../src/escritorio/config.js';
import { lerEquipe, montarEquipeB, VELHO_MS } from '../src/escritorio/equipe.js';

const AGORA = Date.parse('2026-12-18T12:00:00Z');
const bruto = (em: string | undefined, ids = ['a', 'b', 'c']) => ({
  ...(em ? { em } : {}),
  agentes: ids.map((id) => ({ id, nome: id.toUpperCase(), estado: 'trabalhando' })),
});
const fresco = new Date(AGORA - 1000).toISOString();

describe('montarEquipeB', () => {
  it('posição da ordem = estação; vazio e ausente não ocupam', () => {
    const r = montarEquipeB(['a', '', 'c'], bruto(fresco), AGORA);
    expect(r).toEqual([
      { estacao: 'B01', id: 'a', nome: 'A', estado: 'trabalhando' },
      { estacao: 'B03', id: 'c', nome: 'C', estado: 'trabalhando' },
    ]);
  });

  it('id que não está no arquivo: mesa vazia, os outros não mudam', () => {
    const r = montarEquipeB(['a', 'zz', 'c'], bruto(fresco), AGORA);
    expect(r.map((m) => m.estacao)).toEqual(['B01', 'B03']);
  });

  it('em velho ou ausente: todos parado', () => {
    const velho = new Date(AGORA - VELHO_MS - 1).toISOString();
    for (const em of [velho, undefined]) {
      const r = montarEquipeB(['a', 'b'], bruto(em), AGORA);
      expect(r.map((m) => m.estado)).toEqual(['parado', 'parado']);
    }
  });

  it('bruto inválido: []; do 12º em diante ignora', () => {
    for (const x of [null, 'x', { agentes: 3 }]) expect(montarEquipeB(['a'], x, AGORA)).toEqual([]);
    const ids = Array.from({ length: 13 }, (_, i) => `i${i.toString()}`);
    expect(montarEquipeB(ids, bruto(fresco, ids), AGORA)).toHaveLength(11);
  });
});

describe('config e lerEquipe', () => {
  const base = { ESCRITORIO_MODO: 'humano' };

  it('ESCRITORIO_EQUIPE_B e ESCRITORIO_EQUIPE_ARQUIVO', () => {
    const c = lerConfigEscritorio({ ...base, ESCRITORIO_EQUIPE_B: ' a, ,c ' })!;
    expect(c.equipeB).toEqual(['a', '', 'c']);
    expect(c.equipeArquivo).toBe('');
    expect(lerConfigEscritorio(base)!.equipeB).toEqual([]);
  });

  it('arquivo inexistente ou quebrado: []', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pxl-equipe-'));
    const quebrado = path.join(dir, 'q.json');
    fs.writeFileSync(quebrado, '{nao');
    for (const arq of [path.join(dir, 'nao-existe.json'), quebrado]) {
      const c = lerConfigEscritorio({ ...base, ESCRITORIO_EQUIPE_B: 'a', ESCRITORIO_EQUIPE_ARQUIVO: arq })!;
      expect(lerEquipe(c)).toEqual([]);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

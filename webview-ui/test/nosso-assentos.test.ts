import { readFileSync } from 'node:fs';

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { liberarAssentos } from '../src/nosso/presenca/assentos.js';
import { aplicarPessoas, idPessoa } from '../src/nosso/presenca/pessoas.js';
import { OfficeState } from '../src/office/engine/officeState.js';
import { buildDynamicCatalog } from '../src/office/layout/furnitureCatalog.js';
import type { OfficeLayout } from '../src/office/types.js';

const layout = JSON.parse(
  readFileSync(new URL('../public/assets/escritorio-online-layout.json', import.meta.url), 'utf8'),
) as OfficeLayout;

// Catálogo mínimo com os footprints dos manifests: sem ele o OfficeState de teste não bloqueia nada.
const a = (id: string, category: string, w: number, h: number, backgroundTiles = 0) => ({
  id,
  label: id,
  category,
  width: w * 16,
  height: h * 16,
  footprintW: w,
  footprintH: h,
  isDesk: category === 'desks',
  backgroundTiles,
});
const catalog = [
  a('CUSHIONED_CHAIR_BACK', 'chairs', 1, 1),
  a('CUSHIONED_CHAIR_FRONT', 'chairs', 1, 1),
  a('SOFA_FRONT', 'chairs', 2, 1),
  a('DESK_FRONT', 'desks', 3, 2, 1),
  a('TABLE_FRONT', 'desks', 3, 4, 1),
];

beforeAll(() => {
  expect(
    buildDynamicCatalog({
      catalog,
      sprites: Object.fromEntries(catalog.map((c) => [c.id, [['x']]])),
    }),
  ).toBe(true);
});

let os: OfficeState;
beforeEach(() => {
  os = new OfficeState(structuredClone(layout));
});

/** Põe a pessoa 1 em `de` e manda andar até `para`; devolve se andou e o caminho. */
function ir(de: [number, number], para: [number, number]) {
  os.characters.clear();
  aplicarPessoas(os, [{ n: 1, nome: 'Lucas', sala: 'Lucas', col: de[0], row: de[1] }], null);
  const andou = os.walkToTile(idPessoa(1), para[0], para[1]);
  return { andou, path: os.characters.get(idPessoa(1))!.path };
}

describe('nosso/presenca/assentos', () => {
  it('sem liberarAssentos a cadeira bloqueia (modo antigo)', () => {
    expect(ir([4, 7], [4, 5]).andou).toBe(false);
  });

  it('atravessa cadeira/sofá', () => {
    liberarAssentos(os);
    expect(ir([4, 7], [4, 5])).toEqual({
      andou: true,
      path: [
        { col: 4, row: 6 },
        { col: 4, row: 5 },
      ],
    });
    expect(ir([1, 8], [4, 8])).toEqual({
      andou: true,
      path: [
        { col: 2, row: 8 },
        { col: 3, row: 8 },
        { col: 4, row: 8 },
      ],
    });
  });

  it('mesa bloqueia', () => {
    liberarAssentos(os);
    expect(ir([4, 5], [4, 4]).andou).toBe(false);
    expect(ir([14, 5], [14, 6]).andou).toBe(false);
    expect(os.blockedTiles.has('4,4')).toBe(true);
  });

  it('vale de novo depois de recarregar o layout', () => {
    liberarAssentos(os);
    os.rebuildFromLayout(structuredClone(layout));
    expect(ir([4, 7], [4, 5]).andou).toBe(false);
    liberarAssentos(os);
    liberarAssentos(os);
    expect(ir([4, 7], [4, 5]).andou).toBe(true);
  });
});

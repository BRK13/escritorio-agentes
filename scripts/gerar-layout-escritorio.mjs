// Gera webview-ui/public/assets/default-layout-2.json: o mapa do escritório BRK13 (BRU-9212, Task 6).
// Salas nomeadas (areas): Oficina (contas), Chefe, Vendas, Estação, Casa aliada. Só layout: o motor é o do Pixel Agents.
import { writeFileSync } from 'node:fs';

const COLS = 62;
const ROWS = 26;
const tiles = new Array(COLS * ROWS).fill(255);
const areaTiles = new Array(COLS * ROWS).fill(null);
const furniture = [];
let n = 0;
const at = (c, r) => r * COLS + c;
const sala = (x0, y0, x1, y1, piso, area) => {
  for (let r = y0 - 1; r <= y1 + 1; r++) for (let c = x0 - 1; c <= x1 + 1; c++) tiles[at(c, r)] = 0;
  for (let r = y0; r <= y1; r++)
    for (let c = x0; c <= x1; c++) {
      tiles[at(c, r)] = piso;
      areaTiles[at(c, r)] = area;
    }
};
const porta = (c, r, larg = 2) => {
  for (let i = 0; i < larg; i++) tiles[at(c + i, r)] = 9;
};
const mov = (type, col, row) => furniture.push({ uid: `n-${n++}`, type, col, row });
// mesa de 3 de largura: tampo em (c,r), PC em (c+1,r), banco em (c+1,r+2) (o assento)
const mesa = (c, r) => {
  mov('DESK_FRONT', c, r);
  mov('PC_FRONT_OFF', c + 1, r);
  mov('CUSHIONED_BENCH', c + 1, r + 2);
};

sala(1, 1, 21, 15, 7, 'Oficina'); // 7 contas
sala(24, 1, 34, 6, 3, 'Chefe');
sala(24, 9, 34, 15, 4, 'Vendas');
sala(37, 1, 60, 15, 5, 'Casa aliada');
sala(1, 21, 34, 24, 2, 'Estação');
// corredor
for (let r = 17; r <= 19; r++)
  for (let c = 1; c <= 60; c++) {
    tiles[at(c, r)] = 9;
    areaTiles[at(c, r)] = null;
  }
for (const c of [1, 22, 23, 35, 36, 61])
  for (let r = 17; r <= 19; r++) tiles[at(c, r)] = tiles[at(c, r)] === 9 ? 0 : tiles[at(c, r)];
porta(10, 16);
porta(10, 20);
porta(28, 16);
porta(28, 8);
porta(48, 16);
porta(23, 4, 1);
porta(36, 4, 1);

// Oficina: 4 + 3 mesas
for (const c of [2, 6, 10, 14]) mesa(c, 3);
for (const c of [2, 6, 10]) mesa(c, 9);
mov('DOUBLE_BOOKSHELF', 17, 1);
mov('PLANT', 20, 2);
mov('COFFEE', 19, 11);
mov('SMALL_TABLE_FRONT', 18, 12);
mov('CLOCK', 14, 1);
// Chefe
mesa(28, 2);
mov('DOUBLE_BOOKSHELF', 25, 1);
mov('LARGE_PAINTING', 30, 1);
mov('PLANT_2', 33, 5);
// Vendas: sofá e mesa de centro, o balcão onde a moeda cai
mov('SOFA_FRONT', 26, 10);
mov('COFFEE_TABLE', 26, 12);
mov('SOFA_BACK', 26, 14);
mov('WHITEBOARD', 30, 9);
mov('PLANT', 33, 10);
// Casa aliada: 5 + 5 + 1 mesas (11 agentes do Lucas)
for (const c of [38, 42, 46, 50, 54]) mesa(c, 3);
for (const c of [38, 42, 46, 50, 54]) mesa(c, 8);
mesa(38, 12);
mov('DOUBLE_BOOKSHELF', 58, 1);
mov('PLANT_2', 59, 6);
mov('PLANT', 59, 10);
// Estação do trem: bancos de espera e relógio
for (const c of [3, 8, 13, 18, 23, 28]) mov('WOODEN_BENCH', c, 22);
mov('CLOCK', 16, 20);
mov('PLANT_2', 33, 21);

const layout = {
  version: 1,
  cols: COLS,
  rows: ROWS,
  layoutRevision: 2,
  tiles,
  tileColors: tiles.map((t) => (t === 0 || t === 255 ? null : { h: 214, s: 30, b: -100, c: -55 })),
  furniture,
  areas: [
    { label: 'Oficina', color: '#5b8def' },
    { label: 'Chefe', color: '#b05bdc' },
    { label: 'Vendas', color: '#3fbf7f' },
    { label: 'Casa aliada', color: '#e0a030' },
    { label: 'Estação', color: '#d9534f' },
  ],
  areaTiles,
};
writeFileSync(
  new URL('../webview-ui/public/assets/default-layout-2.json', import.meta.url),
  JSON.stringify(layout),
);
console.log('ok', furniture.length, 'moveis');

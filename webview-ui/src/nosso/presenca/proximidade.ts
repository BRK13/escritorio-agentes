import type { Mapa, Pessoa } from './tipos.js';

export const RAIO_TILES = 3;
export const AREA_REUNIAO = 'reuniao';

/** minúsculo sem acento: 'Reunião' -> 'reuniao' */
export function chave(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** chave() do rótulo em areaTiles[row * cols + col], ou null */
export function areaEm(mapa: Mapa, col: number, row: number): string | null {
  if (col < 0 || col >= mapa.cols) return null;
  const rotulo = mapa.areaTiles?.[row * mapa.cols + col];
  return rotulo ? chave(rotulo) : null;
}

/** Grupo de `eu` para a reunião: 'reuniao', os números de quem está perto na mesma área ('0-1'), ou null. */
export function grupoReuniao(eu: number, pessoas: Pessoa[], mapa: Mapa): string | null {
  const minha = pessoas.find((p) => p.n === eu);
  if (!minha) return null;
  const area = areaEm(mapa, minha.col, minha.row);
  if (area === AREA_REUNIAO) return AREA_REUNIAO;
  // mesma área (nunca a Reunião aqui) impede chamada através da parede
  const vizinhos = pessoas.filter((p) => areaEm(mapa, p.col, p.row) === area);
  const grupo = [minha];
  for (let i = 0; i < grupo.length; i++) {
    for (const p of vizinhos) {
      const perto =
        Math.max(Math.abs(p.col - grupo[i].col), Math.abs(p.row - grupo[i].row)) <= RAIO_TILES;
      if (perto && !grupo.includes(p)) grupo.push(p);
    }
  }
  if (grupo.length < 2) return null;
  return grupo
    .map((p) => p.n)
    .sort((a, b) => a - b)
    .join('-');
}

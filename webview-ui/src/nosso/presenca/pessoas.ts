// Pessoas (Bruno, Lucas) como bonecos do motor existente: createCharacter + walkToTile. Ids 900000+n, longe dos agentes.
import { createCharacter } from '../../office/engine/characters.js';
import type { OfficeState } from '../../office/engine/officeState.js';
import { getLoadedCharacterCount } from '../../office/sprites/spriteData.js';
import { type Character, CharacterState, TILE_SIZE } from '../../office/types.js';
import { ehNosso } from '../aliados.js';
import type { Pessoa } from './tipos.js';

export const ID_PESSOA_BASE = 900_000;
export const idPessoa = (n: number): number => ID_PESSOA_BASE + n;
export const ehPessoa = (id: number): boolean => id >= ID_PESSOA_BASE;

function porNoTile(ch: Character, col: number, row: number): void {
  ch.x = col * TILE_SIZE + TILE_SIZE / 2;
  ch.y = row * TILE_SIZE + TILE_SIZE / 2;
  ch.tileCol = col;
  ch.tileRow = row;
  ch.path = [];
}

/** Cria, move e remove os bonecos das pessoas conforme o retrato. Não mexe no boneco de `eu` se ele já existe. */
export function aplicarPessoas(os: OfficeState, pessoas: Pessoa[], eu: number | null): void {
  const presentes = new Set(pessoas.map((p) => idPessoa(p.n)));
  for (const id of [...os.characters.keys()])
    if (ehPessoa(id) && !presentes.has(id)) os.characters.delete(id);

  for (const p of pessoas) {
    const id = idPessoa(p.n);
    const ch = os.characters.get(id);
    if (!ch) {
      const novo = createCharacter(
        id,
        (p.boneco ?? p.n) % Math.max(1, getLoadedCharacterCount()),
        null,
        null,
        0,
      );
      porNoTile(novo, p.col, p.row);
      novo.state = CharacterState.IDLE;
      novo.isActive = false;
      novo.ehPessoa = true;
      novo.directoryName = p.nome;
      os.characters.set(id, novo);
      continue;
    }
    if (p.n === eu) continue;
    const destino = ch.path.at(-1) ?? { col: ch.tileCol, row: ch.tileRow };
    if (destino.col === p.col && destino.row === p.row) continue;
    if (!os.walkToTile(id, p.col, p.row)) {
      porNoTile(ch, p.col, p.row);
      ch.state = CharacterState.IDLE;
    }
  }
}

/** Remove todo boneco que não é pessoa nem estação (agente e sub-agente do servidor). */
export function varrerAgentes(os: OfficeState): void {
  for (const id of [...os.characters.keys()]) {
    if (ehPessoa(id) || ehNosso(id)) continue;
    os.removeAgent(id);
    os.characters.delete(id);
  }
}

const normalizar = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Tile livre da área `sala` mais perto do centro dela; qualquer tile livre se a área não existe; null sem tile livre. */
export function chegada(os: OfficeState, sala: string): { col: number; row: number } | null {
  const { cols, areaTiles = [] } = os.getLayout();
  const ocupados = new Set([...os.characters.values()].map((c) => `${c.tileCol},${c.tileRow}`));
  const livres = os.walkableTiles.filter(({ col, row }) => !ocupados.has(`${col},${row}`));
  const alvo = normalizar(sala);
  const naArea = livres.filter(({ col, row }) => {
    const rotulo = areaTiles[row * cols + col];
    return rotulo != null && normalizar(rotulo) === alvo;
  });
  const lista = naArea.length ? naArea : livres;
  if (!lista.length) return null;
  const cc = lista.reduce((s, t) => s + t.col, 0) / lista.length;
  const cr = lista.reduce((s, t) => s + t.row, 0) / lista.length;
  const d = (t: { col: number; row: number }) => Math.abs(t.col - cc) + Math.abs(t.row - cr);
  return lista.reduce((a, b) => (d(b) < d(a) ? b : a));
}

const TECLAS: Record<string, { dc: number; dr: number }> = {
  arrowup: { dc: 0, dr: -1 },
  arrowdown: { dc: 0, dr: 1 },
  arrowleft: { dc: -1, dr: 0 },
  arrowright: { dc: 1, dr: 0 },
  w: { dc: 0, dr: -1 },
  s: { dc: 0, dr: 1 },
  a: { dc: -1, dr: 0 },
  d: { dc: 1, dr: 0 },
};

/** Setas e WASD -> passo de 1 tile; o resto null. */
export const deltaDaTecla = (key: string): { dc: number; dr: number } | null =>
  TECLAS[key.toLowerCase()] ?? null;

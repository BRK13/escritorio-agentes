import { type OfficeLayout, TILE_SIZE } from '../office/types.js';
import { type Aliado, estadoAliado, type EstadoBoneco, NOMES_ALIADOS } from './escritorio.js';

export interface Estacao {
  chave: string;
  ala: 'A' | 'B';
  paleta: 1 | 2 | 3 | 4;
}

/** Paletas de estacoes.json (modelo do designer, revisão 4): A01..A11 e B01..B11. */
const PALETAS_A = [2, 3, 1, 4, 3, 1, 4, 2, 1, 4, 2] as const;
const PALETAS_B = [1, 4, 2, 3, 4, 2, 3, 1, 2, 3, 1] as const;
const nn = (i: number) => String(i + 1).padStart(2, '0');

export const ESTACOES: readonly Estacao[] = [
  ...PALETAS_A.map((paleta, i): Estacao => ({ chave: 'A' + nn(i), ala: 'A', paleta })),
  ...PALETAS_B.map((paleta, i): Estacao => ({ chave: 'B' + nn(i), ala: 'B', paleta })),
];

/** Id fixo e negativo por estação (A01 = -1 ... B11 = -22); chave desconhecida = 0. */
export const idDaEstacao = (chave: string): number => {
  const i = ESTACOES.findIndex((e) => e.chave === chave);
  return i < 0 ? 0 : -(i + 1);
};

export const IDS_EQUIPE: readonly number[] = ESTACOES.map((e) => idDaEstacao(e.chave));

export interface MembroB {
  estacao: string;
  id: string;
  nome: string;
  estado: string;
}

export interface Ocupante {
  estacao: Estacao;
  id: number;
  nome: string;
  estado: EstadoBoneco;
  aliado?: Aliado;
}

/** Ala A pela posição em NOMES_ALIADOS (estável); ala B pela estação que o server manda. */
export function ocupantes(aliados: Aliado[], equipeB: unknown, agora: Date): Ocupante[] {
  const out: Ocupante[] = [];
  for (const a of aliados) {
    const i = (NOMES_ALIADOS as readonly string[]).indexOf(a.agente);
    if (i < 0) continue;
    const estacao = ESTACOES[i];
    out.push({
      estacao,
      id: idDaEstacao(estacao.chave),
      nome: a.agente,
      estado: estadoAliado(a, agora),
      aliado: a,
    });
  }
  const lista = (equipeB as { equipe?: unknown } | null | undefined)?.equipe;
  if (!Array.isArray(lista)) return out;
  const vistas = new Set<string>();
  for (const m of lista as Partial<MembroB>[]) {
    const estacao = ESTACOES.find((e) => e.ala === 'B' && e.chave === m?.estacao);
    if (!estacao || vistas.has(estacao.chave) || typeof m.nome !== 'string' || !m.nome) continue;
    vistas.add(estacao.chave);
    const estado = m.estado === 'trabalhando' || m.estado === 'esperando' ? m.estado : 'parado';
    out.push({ estacao, id: idDaEstacao(estacao.chave), nome: m.nome, estado });
  }
  return out;
}

/** Até 9 caracteres inteiro; acima, 8 + ponto (cabe na placa de 28 px). */
export const nomeCurto = (nome: string): string =>
  nome.length <= 9 ? nome : nome.slice(0, 8) + '.';

/** Área da placa de nome (px de mapa): 28 x 7 a partir de (2, 18) do desenho da mesa; null sem a mesa. */
export function placaPx(
  layout: OfficeLayout,
  chave: string,
): { x: number; y: number; w: 28; h: 7 } | null {
  const mesa = layout.furniture.find((f) => f.uid === 'desk-' + chave);
  return mesa ? { x: mesa.col * TILE_SIZE + 2, y: mesa.row * TILE_SIZE + 18, w: 28, h: 7 } : null;
}

/**
 * Fonte (px de mapa) e texto da placa: fonte 6 se couber em 26 px (28 menos 1 de cada lado); senão reduz
 * até 4; abaixo disso, forma curta com reticências. `medir` dá a largura do texto na fonte 6.
 */
export function ajustePlaca(
  nome: string,
  medir: (texto: string) => number,
): { texto: string; fonte: number } {
  const LARGURA = 26;
  const w = medir(nome);
  if (w <= LARGURA) return { texto: nome, fonte: 6 };
  if ((w * 4) / 6 <= LARGURA) return { texto: nome, fonte: (6 * LARGURA) / w };
  let k = nome.length - 1;
  while (k > 1 && (medir(nome.slice(0, k) + '…') * 4) / 6 > LARGURA) k--;
  return { texto: nome.slice(0, k) + '…', fonte: 4 };
}

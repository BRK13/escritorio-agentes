/**
 * Ala B do escritório: agentes do OpenBot nas estações B01..B11.
 * O exportador (scripts/escritorio-equipe-export.py) grava o arquivo; aqui só se lê.
 */

import * as fs from 'fs';

import type { ConfigEscritorio } from './config.js';

export const VELHO_MS = 5 * 60_000;
const ESTACOES = 11;
const ESTADOS = ['trabalhando', 'esperando', 'parado'];

export interface MembroB {
  estacao: string;
  id: string;
  nome: string;
  estado: string;
}

/** `ordem[i]` = id da estação B(i+1); '' ou id fora do arquivo = mesa vazia. Arquivo velho: todos parado. */
export function montarEquipeB(ordem: readonly string[], bruto: unknown, agora: number): MembroB[] {
  const o = bruto as { em?: unknown; agentes?: unknown } | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.agentes)) return [];
  const em = typeof o.em === 'string' ? Date.parse(o.em) : NaN;
  const velho = !(agora - em <= VELHO_MS); // NaN (ausente ou inválido) também é velho
  const porId = new Map<string, { nome?: unknown; estado?: unknown }>();
  for (const a of o.agentes as Array<{ id?: unknown; nome?: unknown; estado?: unknown } | null>) {
    if (a && typeof a.id === 'string') porId.set(a.id, a);
  }
  const equipe: MembroB[] = [];
  ordem.slice(0, ESTACOES).forEach((id, i) => {
    const a = porId.get(id);
    if (!id || !a) return;
    const estado = !velho && ESTADOS.includes(a.estado as string) ? (a.estado as string) : 'parado';
    equipe.push({
      estacao: `B${String(i + 1).padStart(2, '0')}`,
      id,
      nome: typeof a.nome === 'string' ? a.nome : id,
      estado,
    });
  });
  return equipe;
}

/** Erro de leitura ou arquivo ausente: sem ala B ([]). */
export function lerEquipe(cfg: ConfigEscritorio, agora = Date.now()): MembroB[] {
  if (!cfg.equipeArquivo) return [];
  try {
    return montarEquipeB(cfg.equipeB, JSON.parse(fs.readFileSync(cfg.equipeArquivo, 'utf8')), agora);
  } catch {
    return [];
  }
}

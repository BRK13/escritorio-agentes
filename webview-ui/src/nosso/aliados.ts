// Cola com o motor: bonecos da casa aliada (os 11 do Lucas) e do chefe. Ids negativos: o resync do servidor só fecha id > 0.
import type { OfficeState } from '../office/engine/officeState.js';
import { type Aliado, aliadosCompletos, estadoAliado } from './escritorio.js';
import { getModo } from './presenca/modo.js';

export const ID_CHEFE = -100;
export const idAliado = (i: number): number => -(i + 1);
export const ehNosso = (id: number): boolean => id < 0;

/** Assentos de uma sala, em ordem de leitura (linha, coluna). */
export function assentosDaSala(os: OfficeState, sala: string): string[] {
  const l = os.getLayout();
  const dentro = [...os.seats.entries()].filter(([uid]) => os.seatZone(uid) === sala);
  void l;
  return dentro
    .sort(([, a], [, b]) => a.seatRow - b.seatRow || a.seatCol - b.seatCol)
    .map(([uid]) => uid);
}

/** Cria (uma vez) e atualiza os bonecos. Chame a cada leitura nova. */
export function sincronizar(os: OfficeState, recebidos: Aliado[], agora: Date): void {
  if (getModo() !== 'agentes') return;
  const lista = aliadosCompletos(recebidos);
  const mesas = assentosDaSala(os, 'Casa aliada');
  lista.forEach((a, i) => {
    const id = idAliado(i);
    if (!os.characters.has(id))
      os.addAgent(id, (i + 2) % 6, Math.floor((i + 2) / 6), mesas[i], true, a.agente);
    const est = estadoAliado(a, agora);
    os.setAgentActive(id, est === 'trabalhando');
    os.setAgentTool(id, est === 'trabalhando' ? 'Edit' : null);
    if (est === 'esperando') os.showWaitingBubble(id, true);
  });
  if (!os.characters.has(ID_CHEFE)) {
    const [mesa] = assentosDaSala(os, 'Chefe');
    os.addAgent(ID_CHEFE, 0, 0, mesa, true, 'Chefe');
    os.setAgentActive(ID_CHEFE, true);
    os.setAgentTool(ID_CHEFE, 'Edit');
  }
}

/** Primeiro tile livre da sala (para o chefe visitar a sala de vendas quando entra venda). */
export function tileDaSala(os: OfficeState, sala: string): { col: number; row: number } | null {
  const t = os.getLayout().areaTiles ?? [];
  const cols = os.getLayout().cols;
  const meio = os.walkableTiles.filter(({ col, row }) => t[row * cols + col] === sala);
  return meio.length ? meio[Math.floor(meio.length / 2)] : null;
}

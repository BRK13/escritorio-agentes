// Cola com o motor: os agentes reais sentados nas 22 estações fixas (ids -1..-22; o resync do servidor só fecha id > 0).
import type { OfficeState } from '../office/engine/officeState.js';
import { IDS_EQUIPE, type Ocupante } from './estacoes.js';
import { getModo } from './presenca/modo.js';

export const ehNosso = (id: number): boolean => IDS_EQUIPE.includes(id);

/** Senta, atualiza e tira os bonecos das estações. Chame a cada leitura nova. */
export function sincronizar(os: OfficeState, lista: Ocupante[]): void {
  if (getModo() === 'pendente') return;
  const porId = new Map(lista.map((o) => [o.id, o]));
  for (const id of IDS_EQUIPE) {
    const ch = os.characters.get(id);
    if (ch && ch.directoryName !== porId.get(id)?.nome) {
      os.removeAgent(id);
      os.characters.delete(id);
    }
  }
  for (const o of lista) {
    const assento = 'agent-' + o.estacao.chave;
    const seat = os.seats.get(assento);
    // cadeira ocupada por outro: não senta (addAgent cairia em qualquer cadeira livre, até sala-16/19)
    if (!seat || (seat.assigned && !os.characters.has(o.id))) continue;
    os.addAgent(o.id, o.estacao.paleta, 0, assento, true, o.nome);
    const trabalhando = o.estado === 'trabalhando';
    os.setAgentActive(o.id, trabalhando);
    os.setAgentTool(o.id, trabalhando ? 'Edit' : null);
    if (o.estado === 'esperando') os.showPermissionBubble(o.id);
    else os.clearPermissionBubble(o.id);
    // fora do trabalho fica sentado (não vagueia pelo escritório)
    if (!trabalhando) os.characters.get(o.id)!.seatTimer = Infinity;
  }
}

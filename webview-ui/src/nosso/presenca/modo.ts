// Modo do escritório: 'humano' (pessoas andando, sem agentes) ou 'agentes' (modo antigo). Começa 'pendente' até o servidor dizer.
export type Modo = 'pendente' | 'humano' | 'agentes';

let modo: Modo = 'pendente';
const assinantes = new Set<() => void>();

export const getModo = (): Modo => modo;

export function setModo(m: Modo): void {
  if (m === modo) return;
  modo = m;
  assinantes.forEach((f) => f());
}

export function assinarModo(f: () => void): () => void {
  assinantes.add(f);
  return () => {
    assinantes.delete(f);
  };
}

/** true no modo humano para toda mensagem de agente: tipo que casa /^(agent|subagent|existingAgents)/ */
export const ignorarNoModoHumano = (tipo: string): boolean =>
  /^(agent|subagent|existingAgents)/.test(tipo);

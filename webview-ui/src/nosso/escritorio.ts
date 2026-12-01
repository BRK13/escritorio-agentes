// Camada nossa (BRK13): contrato do /escritorio.json do hub e eventos por diferença entre duas leituras.
// Puro (sem DOM): testável. Nada aqui chama a rede.

export interface Agente {
  conta: string;
  rotulo?: string | null;
  tarefa?: string | null;
  issue?: string | null;
  minutos?: number | null;
  cinco_horas?: number | null;
  semana_pct?: number | null;
}
export interface Trem {
  pr: number;
  vagoes: number;
  ci: 'verde' | 'vermelho' | 'rodando';
  partiu_em: string | null;
}
export interface Venda {
  produto: string;
  valor_centavos: number;
  em: string;
}
export interface Alerta {
  id: string;
  titulo: string;
  desde: string;
}
export interface Gemini {
  usos_5h: number | null;
  teto_5h: number | null;
  usos_semana: number | null;
  teto_semana: number | null;
}
export interface Aliado {
  agente: string;
  estado: string;
  tarefa?: string | null;
  em?: string | null;
  origem?: string | null;
  issue?: { id: string; url: string } | null;
  pr?: { numero: number; url: string } | null;
  recado?: string | null;
}
export interface Escritorio {
  agentes: Agente[];
  fila: number;
  trem: Trem | null;
  vendas_hoje: Venda[];
  alertas: Alerta[];
  gemini: Gemini | null;
  lucas: { recados_24h: number; prs_abertos: number };
  aliados: Aliado[];
}

/** Os 11 agentes do Lucas (Bruno, 01/12). Ordem = ordem das mesas da casa aliada. */
export const NOMES_ALIADOS = [
  'Atlas',
  'Argos',
  'Hermes',
  'Ártemis',
  'Atena',
  'Têmis',
  'Héstia',
  'Melinoe',
  'Arquiteto',
  'Tech-Lead',
  'Executor',
] as const;

export const COCHILO_MIN = 30;

export type EstadoBoneco = 'trabalhando' | 'parado' | 'esperando' | 'cochilando';

/** Aceita qualquer coisa vinda da rede e devolve um Escritorio completo (chave ausente vira vazio). */
export function normalizar(bruto: unknown): Escritorio {
  const o = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const l = (o.lucas && typeof o.lucas === 'object' ? o.lucas : {}) as Record<string, unknown>;
  return {
    agentes: arr<Agente>(o.agentes),
    fila: typeof o.fila === 'number' ? o.fila : 0,
    trem: o.trem && typeof o.trem === 'object' ? (o.trem as Trem) : null,
    vendas_hoje: arr<Venda>(o.vendas_hoje),
    alertas: arr<Alerta>(o.alertas),
    gemini: o.gemini && typeof o.gemini === 'object' ? (o.gemini as Gemini) : null,
    lucas: {
      recados_24h: typeof l.recados_24h === 'number' ? l.recados_24h : 0,
      prs_abertos: typeof l.prs_abertos === 'number' ? l.prs_abertos : 0,
    },
    aliados: arr<Aliado>(o.aliados),
  };
}

export interface Eventos {
  tremPartiu: boolean;
  tremIncendio: boolean;
  vendasNovas: Venda[];
  alertasNovos: Alerta[];
  alertasResolvidos: string[];
  recadoNovo: boolean;
}

export const chaveVenda = (v: Venda): string => `${v.produto}|${v.valor_centavos}|${v.em}`;

/** Eventos entre a leitura anterior e a nova. Primeira leitura (prev null) não dispara nada: só estabelece a base. */
export function diffEventos(prev: Escritorio | null, next: Escritorio): Eventos {
  if (!prev) {
    return {
      tremPartiu: false,
      tremIncendio: false,
      vendasNovas: [],
      alertasNovos: [],
      alertasResolvidos: [],
      recadoNovo: false,
    };
  }
  const vistas = new Set(prev.vendas_hoje.map(chaveVenda));
  const idsPrev = new Set(prev.alertas.map((a) => a.id));
  const idsNext = new Set(next.alertas.map((a) => a.id));
  return {
    tremPartiu: !!next.trem?.partiu_em && next.trem.partiu_em !== (prev.trem?.partiu_em ?? null),
    tremIncendio: next.trem?.ci === 'vermelho' && prev.trem?.ci !== 'vermelho',
    vendasNovas: next.vendas_hoje.filter((v) => !vistas.has(chaveVenda(v))),
    alertasNovos: next.alertas.filter((a) => !idsPrev.has(a.id)),
    alertasResolvidos: prev.alertas.filter((a) => !idsNext.has(a.id)).map((a) => a.id),
    recadoNovo: next.lucas.recados_24h > prev.lucas.recados_24h,
  };
}

export function totalVendasCentavos(vendas: Venda[]): number {
  return vendas.reduce((s, v) => s + (Number.isFinite(v.valor_centavos) ? v.valor_centavos : 0), 0);
}

export function formatarReais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Estado do boneco aliado: sem status há mais de 30 min, cochila (Bruno 01/12). */
export function estadoAliado(a: Pick<Aliado, 'estado' | 'em'>, agora: Date): EstadoBoneco {
  const t = a.em ? Date.parse(a.em) : NaN;
  if (!Number.isFinite(t) || (agora.getTime() - t) / 60000 > COCHILO_MIN) return 'cochilando';
  return a.estado === 'trabalhando' || a.estado === 'esperando' ? a.estado : 'parado';
}

/** Um Aliado por nome da lista, na ordem das mesas; quem não mandou status ainda aparece cochilando. */
export function aliadosCompletos(recebidos: Aliado[]): Aliado[] {
  const porNome = new Map(recebidos.map((a) => [a.agente, a]));
  return NOMES_ALIADOS.map(
    (n) => porNome.get(n) ?? { agente: n, estado: 'parado', tarefa: null, em: null, origem: null },
  );
}

/** Barra de energia: 0-100 restante a partir de % usado; null = sem dado. */
export function energia(usadoPct: number | null | undefined): number | null {
  if (usadoPct == null || !Number.isFinite(usadoPct)) return null;
  return Math.max(0, Math.min(100, Math.round(100 - usadoPct)));
}

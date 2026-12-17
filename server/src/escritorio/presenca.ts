/**
 * Estado de presença do escritório online: quem está conectado e onde.
 * Puro: o transporte entra como a função `enviar` de cada socket.
 */

import type { PessoaCfg } from './config.js';

export interface PessoaPos extends PessoaCfg {
  col: number;
  row: number;
}

type Enviar = (m: Record<string, unknown>) => void;

const TILE_MAX = 255;

function tileValido(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= TILE_MAX;
}

export class Presenca {
  private readonly conectados = new Map<number, { pessoa: PessoaCfg; sockets: Set<Enviar> }>();
  private readonly posicoes = new Map<number, { col: number; row: number }>();

  /** Registra um socket da pessoa, manda a ele o retrato atual e devolve a função de saída. */
  entrar(p: PessoaCfg, enviar: Enviar): () => void {
    const atual = this.conectados.get(p.n) ?? { pessoa: p, sockets: new Set<Enviar>() };
    atual.sockets.add(enviar);
    this.conectados.set(p.n, atual);
    enviar(this.retrato());
    return () => {
      atual.sockets.delete(enviar);
      // Outra aba da mesma pessoa ainda aberta: o boneco fica.
      if (atual.sockets.size > 0 || this.conectados.get(p.n) !== atual) return;
      this.conectados.delete(p.n);
      if (this.posicoes.delete(p.n)) this.espalhar();
    };
  }

  /** Só inteiros 0..255; fora disso ignora. Mudou => manda `pessoas` a todos. */
  mover(n: number, col: unknown, row: unknown): void {
    if (!this.conectados.has(n) || !tileValido(col) || !tileValido(row)) return;
    const antes = this.posicoes.get(n);
    if (antes?.col === col && antes.row === row) return;
    this.posicoes.set(n, { col, row });
    this.espalhar();
  }

  /** Só quem está conectado E já tem posição, ordenado por n. */
  snapshot(): PessoaPos[] {
    const lista: PessoaPos[] = [];
    for (const [n, { pessoa }] of this.conectados) {
      const pos = this.posicoes.get(n);
      if (pos) lista.push({ ...pessoa, ...pos });
    }
    return lista.sort((a, b) => a.n - b.n);
  }

  private retrato(): Record<string, unknown> {
    return { type: 'pessoas', pessoas: this.snapshot() };
  }

  private espalhar(): void {
    const m = this.retrato();
    for (const { sockets } of this.conectados.values()) for (const enviar of sockets) enviar(m);
  }
}

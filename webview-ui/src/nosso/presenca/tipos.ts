export interface Pessoa {
  n: number;
  nome: string;
  sala: string;
  boneco?: number; // índice do personagem escolhido; ausente = n
  col: number;
  row: number;
}

export interface Mapa {
  cols: number;
  areaTiles?: Array<string | null>;
}

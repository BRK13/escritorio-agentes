export interface Pessoa {
  n: number;
  nome: string;
  sala: string;
  col: number;
  row: number;
}

export interface Mapa {
  cols: number;
  areaTiles?: Array<string | null>;
}

/**
 * Configuração do escritório online (modo humano) e identidade de quem conecta.
 * Puro: lê um env e uma requisição já recebida; sem Fastify, sem I/O.
 */

import { isLoopbackHost } from '../wsAuth.js';

export const WS_CLOSE_SEM_IDENTIDADE = 4401;

export interface PessoaCfg {
  n: number;
  nome: string;
  sala: string;
  boneco: number; // índice do personagem (core/src/defaultCharacterProfiles.ts); cada pessoa escolhe o seu
}

export interface ConfigEscritorio {
  pessoas: ReadonlyMap<string, PessoaCfg>; // chave: e-mail minúsculo, sem espaços
  cabecalho: string; // minúsculo
  meet: string; // link fixo do Google Meet; '' = sem reunião configurada
  identidadeTeste: boolean;
  layout: Record<string, unknown> | null; // null aqui; o cli.ts preenche
  equipeB: readonly string[]; // ESCRITORIO_EQUIPE_B: ids do OpenBot por vírgula; posição = B01..B11; vazio = mesa vazia
  equipeArquivo: string; // ESCRITORIO_EQUIPE_ARQUIVO (saída do exportador); '' = sem ala B
}

// só o Meet: o cliente abre este link numa aba nova
const MEET_VALIDO = /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/;

/**
 * `email=Nome:sala[:boneco],...`; entrada sem `=` ou sem `:` é pulada e `n` conta só as válidas.
 * `boneco` = índice do personagem (0 Suit, 1 Dress, 2 Spike, 3 Aura, 4 Tidy, 5 Bob); ausente ou inválido = `n`.
 */
function lerPessoas(texto: string): Map<string, PessoaCfg> {
  const pessoas = new Map<string, PessoaCfg>();
  for (const item of texto.split(',')) {
    const [email, resto] = item.split('=', 2);
    const [nome, sala, boneco] = (resto ?? '').split(':', 3);
    if (!email?.trim() || !nome?.trim() || !sala?.trim()) continue;
    pessoas.set(email.trim().toLowerCase(), {
      n: pessoas.size,
      nome: nome.trim(),
      sala: sala.trim(),
      boneco: /^\d{1,2}$/.test(boneco?.trim() ?? '') ? Number(boneco!.trim()) : pessoas.size,
    });
  }
  return pessoas;
}

/** null quando ESCRITORIO_MODO !== 'humano'. Lança Error se ESCRITORIO_MEET_URL não for https://meet.google.com/<código>. */
export function lerConfigEscritorio(env: NodeJS.ProcessEnv): ConfigEscritorio | null {
  if (env.ESCRITORIO_MODO !== 'humano') return null;
  const meet = env.ESCRITORIO_MEET_URL?.trim() ?? '';
  // Não cita o valor: o link é o acesso à sala.
  if (meet && !MEET_VALIDO.test(meet)) {
    throw new Error('ESCRITORIO_MEET_URL inválido: use https://meet.google.com/<código>');
  }
  return {
    pessoas: lerPessoas(env.ESCRITORIO_PESSOAS ?? ''),
    cabecalho: (env.ESCRITORIO_CABECALHO_USUARIO ?? 'x-kronos-usuario').toLowerCase(),
    meet,
    identidadeTeste: env.ESCRITORIO_IDENTIDADE_TESTE === '1',
    layout: null,
    equipeB: env.ESCRITORIO_EQUIPE_B ? env.ESCRITORIO_EQUIPE_B.split(',').map((x) => x.trim()) : [],
    equipeArquivo: env.ESCRITORIO_EQUIPE_ARQUIVO?.trim() ?? '',
  };
}

/**
 * Quem é esta requisição: o cabeçalho confiável do forwardAuth; ou, só com
 * ESCRITORIO_IDENTIDADE_TESTE=1 e Host loopback, o `?pessoa=` da url.
 * Cabeçalho presente mas desconhecido não cai no modo teste.
 */
export function identificar(
  cfg: ConfigEscritorio,
  req: { headers: Record<string, string | string[] | undefined>; url?: string },
): PessoaCfg | null {
  const cabecalho = req.headers[cfg.cabecalho];
  if (typeof cabecalho === 'string') {
    return cfg.pessoas.get(cabecalho.trim().toLowerCase()) ?? null;
  }
  if (cabecalho !== undefined) return null;
  const host = req.headers.host;
  if (!cfg.identidadeTeste || typeof host !== 'string' || !isLoopbackHost(host)) return null;
  let pessoa: string;
  try {
    // Base fictícia porque `req.url` é relativo ao caminho (como em wsAuth.standaloneTokenValid).
    pessoa = new URL(req.url ?? '', 'http://localhost').searchParams.get('pessoa') ?? '';
  } catch {
    return null;
  }
  return cfg.pessoas.get(pessoa.trim().toLowerCase()) ?? null;
}

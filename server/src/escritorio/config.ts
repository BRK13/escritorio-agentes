/**
 * Configuração do escritório online (modo humano) e identidade de quem conecta.
 * Puro: lê um env e uma requisição já recebida; sem Fastify, sem I/O.
 */

import * as crypto from 'crypto';

import { isLoopbackHost } from '../wsAuth.js';

export const WS_CLOSE_SEM_IDENTIDADE = 4401;

export interface PessoaCfg {
  n: number;
  nome: string;
  sala: string;
}

export interface ConfigEscritorio {
  pessoas: ReadonlyMap<string, PessoaCfg>; // chave: e-mail minúsculo, sem espaços
  cabecalho: string; // minúsculo
  prefixo: string;
  identidadeTeste: boolean;
  layout: Record<string, unknown> | null; // null aqui; o cli.ts preenche
}

const PREFIXO_VALIDO = /^[A-Za-z0-9]{12,}$/;

/** `email=Nome:sala,...`; entrada sem `=` ou sem `:` é pulada e `n` conta só as válidas. */
function lerPessoas(texto: string): Map<string, PessoaCfg> {
  const pessoas = new Map<string, PessoaCfg>();
  for (const item of texto.split(',')) {
    const [email, resto] = item.split('=', 2);
    const [nome, sala] = (resto ?? '').split(':', 2);
    if (!email?.trim() || !nome?.trim() || !sala?.trim()) continue;
    pessoas.set(email.trim().toLowerCase(), {
      n: pessoas.size,
      nome: nome.trim(),
      sala: sala.trim(),
    });
  }
  return pessoas;
}

/** null quando ESCRITORIO_MODO !== 'humano'. Lança Error se ESCRITORIO_JITSI_PREFIXO vier fora de ^[A-Za-z0-9]{12,}$. */
export function lerConfigEscritorio(env: NodeJS.ProcessEnv): ConfigEscritorio | null {
  if (env.ESCRITORIO_MODO !== 'humano') return null;
  const prefixo = env.ESCRITORIO_JITSI_PREFIXO ?? crypto.randomBytes(8).toString('hex');
  // Não cita o valor: o prefixo é o segredo da sala Jitsi.
  if (!PREFIXO_VALIDO.test(prefixo)) {
    throw new Error('ESCRITORIO_JITSI_PREFIXO inválido: use ^[A-Za-z0-9]{12,}$');
  }
  return {
    pessoas: lerPessoas(env.ESCRITORIO_PESSOAS ?? ''),
    cabecalho: (env.ESCRITORIO_CABECALHO_USUARIO ?? 'x-kronos-usuario').toLowerCase(),
    prefixo,
    identidadeTeste: env.ESCRITORIO_IDENTIDADE_TESTE === '1',
    layout: null,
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

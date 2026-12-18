import { useEffect, useRef, useState } from 'react';

import { diffEventos, type Escritorio, type Eventos, normalizar } from './escritorio.js';

export const INTERVALO_MS = 15000;

/** Caminho do JSON do hub: mesmo host do painel, fora do prefixo /escritorio/ (o app roda sob ele). */
export const URL_JSON = '/escritorio.json';

export interface EstadoEscritorio {
  dados: Escritorio | null;
  eventos: Eventos | null;
  /** true quando a última leitura falhou: a tela segue com o último dado e mostra um aviso pequeno. */
  fora: boolean;
}

export function useEscritorio(
  url: string = URL_JSON,
  intervaloMs: number = INTERVALO_MS,
): EstadoEscritorio {
  const [estado, setEstado] = useState<EstadoEscritorio>({
    dados: null,
    eventos: null,
    fora: false,
  });
  const anterior = useRef<Escritorio | null>(null);
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      try {
        const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const novo = normalizar(await r.json());
        if (!vivo) return;
        const eventos = diffEventos(anterior.current, novo);
        anterior.current = novo;
        setEstado({ dados: novo, eventos, fora: false });
      } catch {
        if (vivo) setEstado((e) => ({ ...e, eventos: null, fora: true }));
      }
    };
    void ler();
    const t = setInterval(() => void ler(), intervaloMs);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [url, intervaloMs]);
  return estado;
}

/** Ala B (relativo ao app, que roda sob /escritorio/): corpo cru da última leitura boa; null antes e em erro. */
export function useEquipeB(url = './equipe.json', intervaloMs: number = INTERVALO_MS): unknown {
  const [corpo, setCorpo] = useState<unknown>(null);
  useEffect(() => {
    let vivo = true;
    const ler = async () => {
      try {
        const r = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const novo: unknown = await r.json();
        if (vivo) setCorpo(novo);
      } catch {
        // mantém o último dado: o servidor já marca todos parados se o arquivo do exportador estiver velho
      }
    };
    void ler();
    const t = setInterval(() => void ler(), intervaloMs);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [url, intervaloMs]);
  return corpo;
}

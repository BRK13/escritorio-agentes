// Cola do escritório online: /ws/presenca (ola, pessoas, mover) -> bonecos no motor, clique e teclado -> mover.
import { useCallback, useEffect, useRef, useState } from 'react';

import type { OfficeState } from '../../office/engine/officeState.js';
import { isBrowserRuntime } from '../../runtime.js';
import { webSocketPath } from '../../transport/webSocketPath.js';
import { liberarAssentos } from './assentos.js';
import { setModo } from './modo.js';
import { aplicarPessoas, chegada, deltaDaTecla, idPessoa, varrerAgentes } from './pessoas.js';
import type { Pessoa } from './tipos.js';

type Eu = { n: number; nome: string; sala: string };

export interface EstadoPresenca {
  eu: Eu | null; // null = espectador ou modo antigo
  pessoas: Pessoa[];
  meet: string; // link fixo do Google Meet; '' = sem reunião configurada
  andarPara(col: number, row: number): void;
}

const WS_CLOSE_SEM_IDENTIDADE = 4401;
const RECONECTA_MS = 3000;

function urlPresenca(): string {
  const protocolo = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  // ?pessoa= só vale no modo de teste do servidor (Host loopback)
  const pessoa = new URLSearchParams(window.location.search).get('pessoa');
  return `${protocolo}//${window.location.host}${webSocketPath(window.location.pathname)}/presenca${
    pessoa ? `?pessoa=${encodeURIComponent(pessoa)}` : ''
  }`;
}

function enviarMover(ws: WebSocket | null, col: number, row: number): void {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'mover', col, row }));
}

function editando(alvo: EventTarget | null): boolean {
  return (
    alvo instanceof HTMLElement &&
    (alvo.isContentEditable || alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')
  );
}

export function usePresenca(os: OfficeState, layoutPronto: boolean): EstadoPresenca {
  const [eu, setEu] = useState<Eu | null>(null);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [meet, setMeet] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!isBrowserRuntime) {
      setModo('agentes');
      return;
    }
    if (!layoutPronto) return;
    let fechado = false;
    let teveOla = false;
    let meu: Eu | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const conectar = () => {
      const ws = new WebSocket(urlPresenca());
      wsRef.current = ws;
      ws.onmessage = (e: MessageEvent) => {
        let m: { type?: unknown; eu?: Eu; meet?: string; pessoas?: Pessoa[] };
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (m.type === 'ola' && m.eu) {
          teveOla = true;
          meu = m.eu;
          setModo('humano');
          varrerAgentes(os);
          setEu(m.eu);
          setMeet(m.meet ?? '');
        } else if (m.type === 'pessoas' && meu && Array.isArray(m.pessoas)) {
          const lista = m.pessoas;
          const n = meu.n;
          let extra: Pessoa | null = null;
          // Fora do retrato (entrada ou reconexão): o meu boneco fica onde está ou nasce na minha sala.
          if (!lista.some((p) => p.n === n)) {
            const ch = os.characters.get(idPessoa(n));
            const t = ch
              ? (ch.path.at(-1) ?? { col: ch.tileCol, row: ch.tileRow })
              : chegada(os, meu.sala);
            if (t) {
              extra = { ...meu, col: t.col, row: t.row };
              enviarMover(ws, t.col, t.row);
            }
          }
          liberarAssentos(os); // rebuildFromLayout (layoutLoaded, editor) bloqueia os assentos de novo
          aplicarPessoas(os, extra ? [...lista, extra] : lista, n);
          setPessoas(lista);
        }
      };
      // onerror sempre vem seguido de close, então a falha de conexão cai aqui também
      ws.onclose = (e: CloseEvent) => {
        if (fechado) return;
        if (!teveOla) {
          // 4401: modo humano sem identidade (espectador); outro: servidor no modo antigo, sem /ws/presenca
          setModo(e.code === WS_CLOSE_SEM_IDENTIDADE ? 'humano' : 'agentes');
          return;
        }
        timer = setTimeout(conectar, RECONECTA_MS);
      };
    };
    conectar();
    return () => {
      fechado = true;
      clearTimeout(timer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [os, layoutPronto]);

  const andarPara = useCallback(
    (col: number, row: number) => {
      if (!eu) return;
      liberarAssentos(os);
      if (os.walkToTile(idPessoa(eu.n), col, row)) enviarMover(wsRef.current, col, row);
    },
    [eu, os],
  );

  useEffect(() => {
    if (!eu) return;
    const tecla = (e: KeyboardEvent) => {
      const d = deltaDaTecla(e.key);
      if (!d || e.ctrlKey || e.metaKey || e.altKey || editando(e.target)) return;
      e.preventDefault();
      const ch = os.characters.get(idPessoa(eu.n));
      // andando: walkToTile zera o passo e a repetição da tecla travaria o boneco
      if (!ch || ch.path.length > 0) return;
      andarPara(ch.tileCol + d.dc, ch.tileRow + d.dr);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [eu, os, andarPara]);

  return { eu, pessoas, meet, andarPara };
}

// Nomes e HUD da reunião (Google Meet em aba própria) do escritório online. Visual do modelo do designer (modelo.html).
import '../nosso.css';

import {
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  useEffect,
  useReducer,
  useState,
} from 'react';

import type { OfficeState } from '../../office/engine/officeState.js';
import { overlayProjection } from '../../office/projection.js';
import { ehPessoa } from './pessoas.js';
import { grupoReuniao } from './proximidade.js';
import { Reuniao } from './reuniao.js';
import type { EstadoPresenca } from './usePresenca.js';

interface Props {
  presenca: EstadoPresenca;
  officeState: OfficeState;
  containerRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  panRef: MutableRefObject<{ x: number; y: number }>;
}

export function PresencaEscritorio({
  presenca,
  officeState,
  containerRef,
  zoom,
  panRef,
}: Props): ReactNode {
  const { eu, pessoas, meet } = presenca;
  const [, forcarRender] = useReducer((n: number) => n + 1, 0);
  const [reuniao] = useState(() => new Reuniao());
  const perto = eu ? grupoReuniao(eu.n, pessoas, officeState.getLayout()) !== null : false;

  // o motor anima por rAF; aqui só reposicionamos os nomes
  useEffect(() => {
    if (!eu) return;
    let id = 0;
    const loop = () => {
      forcarRender();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [eu]);

  useEffect(() => reuniao.sincronizar(perto, meet), [reuniao, perto, meet]);

  if (!eu) return null;

  const el = containerRef.current;
  let nomes: ReactNode = null;
  if (el) {
    const p = overlayProjection(
      officeState.getLayout(),
      el.getBoundingClientRect(),
      zoom,
      panRef.current,
      window.devicePixelRatio || 1,
    );
    nomes = [...officeState.characters.values()]
      .filter((ch) => ehPessoa(ch.id))
      .map((ch) => (
        <span
          key={ch.id}
          className="n-nome"
          style={{ left: p.toScreenX(ch.x), top: p.toScreenY(ch.y) - 22 * zoom }}
        >
          {ch.directoryName}
        </span>
      ));
  }

  return (
    <div className="nosso" data-testid="presenca">
      {nomes}
      <section className="n-hud" aria-label="Reunião">
        <div className="n-ctrl">
          <button type="button" disabled={!meet} onClick={() => reuniao.entrar(meet)}>
            Entrar na reunião
          </button>
          <p role="status">
            {!meet
              ? 'Sala do Meet não configurada'
              : reuniao.aberta
                ? 'Meet aberto em outra aba'
                : perto
                  ? 'Reunião por perto: entre no Meet'
                  : 'Ninguém por perto'}
          </p>
        </div>
      </section>
    </div>
  );
}

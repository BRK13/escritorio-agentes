// Nomes, HUD (mic, vídeo) e janela Jitsi do escritório online. Visual do modelo do designer (modelo.html).
import '../nosso.css';

import {
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';

import type { OfficeState } from '../../office/engine/officeState.js';
import { overlayProjection } from '../../office/projection.js';
import { Chamada, fabricaJitsi } from './jitsi.js';
import { ehPessoa } from './pessoas.js';
import { salaJitsi } from './proximidade.js';
import type { EstadoPresenca } from './usePresenca.js';

interface Props {
  presenca: EstadoPresenca;
  officeState: OfficeState;
  containerRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  panRef: MutableRefObject<{ x: number; y: number }>;
}

// arte do modelo: btn<0 mic|1 vídeo><0 desligado|1 ligado>
const arte = (i: number, ligado: boolean) =>
  `./assets/escritorio-online/btn${i}${ligado ? 1 : 0}.png`;

export function PresencaEscritorio({
  presenca,
  officeState,
  containerRef,
  zoom,
  panRef,
}: Props): ReactNode {
  const { eu, pessoas, prefixo } = presenca;
  const [, forcarRender] = useReducer((n: number) => n + 1, 0);
  const [chamada] = useState(() => new Chamada(fabricaJitsi, forcarRender));
  const divVideoRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!eu) return;
    void chamada.sincronizar(
      salaJitsi(eu.n, pessoas, officeState.getLayout(), prefixo),
      eu.nome,
      divVideoRef.current,
    );
  }, [chamada, eu, pessoas, prefixo, officeState]);

  useEffect(() => {
    const sair = () => void chamada.sincronizar(null, '', null);
    window.addEventListener('pagehide', sair);
    return () => {
      window.removeEventListener('pagehide', sair);
      sair();
    };
  }, [chamada]);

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
      <section className="n-hud" aria-label="Controles da chamada">
        <div className="n-ctrl">
          <button
            type="button"
            aria-label="Microfone"
            aria-pressed={chamada.mic}
            onClick={() => chamada.alternarMic()}
          >
            <img src={arte(0, chamada.mic)} alt="" />
          </button>
          <button
            type="button"
            aria-label="Vídeo"
            aria-pressed={chamada.video}
            onClick={() => chamada.alternarVideo()}
          >
            <img src={arte(1, chamada.video)} alt="" />
          </button>
        </div>
        <div ref={divVideoRef} className="n-video" hidden={!chamada.sala} />
      </section>
    </div>
  );
}

import './nosso.css';

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { OfficeState } from '../office/engine/officeState.js';
import { overlayProjection } from '../office/projection.js';
import { sincronizar } from './aliados.js';
import { energia, formatarReais, totalVendasCentavos } from './escritorio.js';
import { ajustePlaca, ocupantes, placaPx } from './estacoes.js';
import { assinarModo, getModo } from './presenca/modo.js';
import { useEquipeB, useEscritorio } from './useEscritorio.js';

interface Props {
  officeState: OfficeState;
  containerRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  panRef: RefObject<{ x: number; y: number }>;
  /** Id (negativo) do boneco nosso tocado no mapa. */
  selecionado: number | null;
  onFechar: () => void;
  url?: string;
}

function bipe(): void {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(988, ac.currentTime);
    o.frequency.setValueAtTime(1319, ac.currentTime + 0.08);
    g.gain.setValueAtTime(0.05, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.3);
  } catch {
    /* sem áudio liberado: a moeda segue sem som */
  }
}

const medidas = new Map<string, number>();
let ctxMedida: CanvasRenderingContext2D | null | undefined;
/** Largura do texto na fonte da placa (bold 6px Arial), medida a 60 px para não sofrer arredondamento. */
function medirPlaca(texto: string): number {
  let w = medidas.get(texto);
  if (w === undefined) {
    ctxMedida ??= document.createElement('canvas').getContext('2d');
    if (!ctxMedida) return texto.length * 4; // sem canvas: estimativa larga, cai na forma curta
    ctxMedida.font = 'bold 60px Arial, sans-serif';
    w = ctxMedida.measureText(texto).width / 10;
    medidas.set(texto, w);
  }
  return w;
}

const rotuloEstado: Record<string, string> = {
  trabalhando: 'trabalhando',
  parado: 'parado',
  esperando: 'esperando',
  cochilando: 'cochilando (sem status há mais de 30 min)',
};

function Barra({ rotulo, restante }: { rotulo: string; restante: number | null }) {
  const cor =
    restante == null
      ? 'var(--n-brd)'
      : restante > 40
        ? 'var(--n-ok)'
        : restante > 15
          ? 'var(--n-warn)'
          : 'var(--n-bad)';
  return (
    <span title={restante == null ? `${rotulo}: sem dado` : `${rotulo}: ${restante}% de energia`}>
      {rotulo}{' '}
      <span className="n-bar">
        <i style={{ width: `${restante ?? 0}%`, background: cor }} />
      </span>{' '}
    </span>
  );
}

export function NossoEscritorio({
  officeState,
  containerRef,
  zoom,
  panRef,
  selecionado,
  onFechar,
  url,
}: Props) {
  const { dados, eventos, fora } = useEscritorio(url);
  const equipeB = useEquipeB();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [moedas, setMoedas] = useState<number[]>([]);
  const [partiu, setPartiu] = useState(0);
  const mudo = useRef(false);
  const modo = useSyncExternalStore(assinarModo, getModo); // sincronizar roda de novo quando sai de 'pendente'

  // o motor anima por rAF; aqui só reposicionamos as placas
  useEffect(() => {
    let id = 0;
    const loop = () => {
      tick();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    sincronizar(officeState, ocupantes(dados?.aliados ?? [], equipeB, new Date()));
  }, [dados, equipeB, officeState, modo]);

  useEffect(() => {
    if (!eventos) return;
    if (eventos.tremPartiu) setPartiu((n) => n + 1);
    if (eventos.vendasNovas.length) {
      const t0 = Date.now();
      setMoedas((m) => [...m, ...eventos.vendasNovas.map((_, i) => t0 + i)]);
      if (!mudo.current) bipe();
    }
  }, [eventos]);

  const el = containerRef.current;
  const agora = new Date();
  const lista = ocupantes(dados?.aliados ?? [], equipeB, agora);
  let placas: ReactNode = null;
  if (el) {
    const layout = officeState.getLayout();
    const dpr = window.devicePixelRatio || 1;
    const p = overlayProjection(layout, el.getBoundingClientRect(), zoom, panRef.current, dpr);
    // fonte do modelo (6 px de mapa, teto 19) em px de tela: zoom é px do aparelho
    const fonte6 = Math.min(19, Math.floor(6 * zoom)) / dpr;
    placas = lista.map((o) => {
      const r = placaPx(layout, o.estacao.chave);
      // sem boneco sentado a mesa fica só com o número
      if (!r || !officeState.characters.has(o.id)) return null;
      const left = p.toScreenX(r.x);
      const top = p.toScreenY(r.y);
      const { texto, fonte } = ajustePlaca(o.nome, medirPlaca);
      return (
        <span
          key={o.id}
          className={`n-placa n-ala-${o.estacao.ala}`}
          title={o.nome}
          style={{
            left,
            top,
            width: p.toScreenX(r.x + r.w) - left,
            height: p.toScreenY(r.y + r.h) - top,
            fontSize: (fonte6 * fonte) / 6,
          }}
        >
          {texto}
        </span>
      );
    });
  }

  const vendas = dados?.vendas_hoje ?? [];
  const ali = lista.find((o) => o.id === selecionado);
  const trem = dados?.trem;
  const gem = dados?.gemini;

  return (
    <div className="nosso" data-testid="nosso">
      {placas}
      <div className="n-top">
        <span className="n-box" data-testid="moeda-total">
          Hoje {formatarReais(totalVendasCentavos(vendas))} · {vendas.length}{' '}
          {vendas.length === 1 ? 'venda' : 'vendas'}
        </span>
        <span className="n-box">
          {(dados?.agentes ?? []).map((a) => (
            <Barra key={a.conta} rotulo={a.conta} restante={energia(a.semana_pct)} />
          ))}
          {gem ? (
            <Barra
              rotulo="gemini"
              restante={
                gem.teto_semana ? energia(((gem.usos_semana ?? 0) / gem.teto_semana) * 100) : null
              }
            />
          ) : null}
          {dados ? <span>· fila {dados.fila}</span> : null}
        </span>
        {(dados?.alertas ?? []).slice(0, 4).map((a) => (
          <span key={a.id} className="n-sirene" role="alert">
            ! {a.titulo}
          </span>
        ))}
        {fora ? (
          <span className="n-box n-aviso" role="status">
            hub fora do ar: dados parados
          </span>
        ) : null}
        <button
          type="button"
          className="n-btn n-box"
          onClick={() => {
            mudo.current = !mudo.current;
          }}
          aria-label="alternar som da moeda"
        >
          som
        </button>
      </div>
      {moedas.map((m) => (
        <span
          key={m}
          className="n-moeda"
          onAnimationEnd={() => setMoedas((x) => x.filter((y) => y !== m))}
        >
          $
        </span>
      ))}
      <div className="n-trilho" aria-label="trem">
        <span key={partiu} className={`n-trem${partiu ? ' n-parte' : ''}`} data-testid="trem">
          {trem
            ? `${trem.ci === 'vermelho' ? '[FOGO] ' : ''}[TREM #${trem.pr}]${'[]'.repeat(Math.min(trem.vagoes, 8))}`
            : 'sem trem na estação'}
        </span>
      </div>
      {ali && (
        <div className="n-box n-cartao" data-testid="cartao">
          <strong>{ali.nome}</strong> · {rotuloEstado[ali.estado]}
          {ali.aliado ? (
            <>
              <div>{ali.aliado.tarefa || 'sem tarefa informada'}</div>
              {ali.aliado.issue ? (
                <div>
                  <a href={ali.aliado.issue.url} target="_blank" rel="noreferrer">
                    {ali.aliado.issue.id}
                  </a>
                </div>
              ) : null}
              {ali.aliado.pr ? (
                <div>
                  <a href={ali.aliado.pr.url} target="_blank" rel="noreferrer">
                    PR #{ali.aliado.pr.numero}
                  </a>
                </div>
              ) : null}
              <div className="n-aviso">
                {ali.aliado.recado
                  ? `último recado: ${ali.aliado.recado}`
                  : `recados 24h (casa do Lucas): ${dados?.lucas.recados_24h ?? 0}`}
              </div>
            </>
          ) : null}
          <button type="button" className="n-btn" onClick={onFechar}>
            fechar
          </button>
        </div>
      )}
    </div>
  );
}

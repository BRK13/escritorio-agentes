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
import { ID_CHEFE, idAliado, sincronizar, tileDaSala } from './aliados.js';
import {
  type Aliado,
  aliadosCompletos,
  energia,
  estadoAliado,
  formatarReais,
  totalVendasCentavos,
} from './escritorio.js';
import { assinarModo, getModo } from './presenca/modo.js';
import { useEscritorio } from './useEscritorio.js';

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
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const [moedas, setMoedas] = useState<number[]>([]);
  const [partiu, setPartiu] = useState(0);
  const mudo = useRef(false);
  const modo = useSyncExternalStore(assinarModo, getModo); // sincronizar roda de novo quando sai de 'pendente'

  // o motor anima por rAF; aqui só reposicionamos os nomes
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
    sincronizar(officeState, dados?.aliados ?? [], new Date());
  }, [dados, officeState, modo]);

  useEffect(() => {
    if (!eventos) return;
    if (eventos.tremPartiu) setPartiu((n) => n + 1);
    if (eventos.vendasNovas.length) {
      const t0 = Date.now();
      setMoedas((m) => [...m, ...eventos.vendasNovas.map((_, i) => t0 + i)]);
      if (!mudo.current) bipe();
      const alvo = tileDaSala(officeState, 'Vendas');
      if (alvo) officeState.walkToTile(ID_CHEFE, alvo.col, alvo.row);
      setTimeout(() => {
        if (officeState.characters.get(ID_CHEFE)?.seatId) officeState.sendToSeat(ID_CHEFE);
      }, 20000);
    }
  }, [eventos, officeState]);

  const el = containerRef.current;
  const agora = new Date();
  const lista: Aliado[] = aliadosCompletos(dados?.aliados ?? []);
  let nomes: ReactNode = null;
  if (el) {
    const p = overlayProjection(
      officeState.getLayout(),
      el.getBoundingClientRect(),
      zoom,
      panRef.current,
      window.devicePixelRatio || 1,
    );
    nomes = lista.map((a, i) => {
      const ch = officeState.characters.get(idAliado(i));
      if (!ch) return null;
      const est = estadoAliado(a, agora);
      return (
        <span
          key={a.agente}
          className="n-nome"
          style={{ left: p.toScreenX(ch.x), top: p.toScreenY(ch.y) - 22 * zoom }}
        >
          {a.agente}
          {est === 'cochilando' ? ' zZ' : ''}
        </span>
      );
    });
  }

  const vendas = dados?.vendas_hoje ?? [];
  const ali =
    selecionado != null && selecionado <= -1 && selecionado >= -11 ? lista[-selecionado - 1] : null;
  const trem = dados?.trem;
  const gem = dados?.gemini;
  const cartaoChefe = selecionado === ID_CHEFE;

  return (
    <div className="nosso" data-testid="nosso">
      {nomes}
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
      {(ali || cartaoChefe) && (
        <div className="n-box n-cartao" data-testid="cartao">
          {ali ? (
            <>
              <strong>{ali.agente}</strong> · {rotuloEstado[estadoAliado(ali, agora)]}
              <div>{ali.tarefa || 'sem tarefa informada'}</div>
              {ali.issue ? (
                <div>
                  <a href={ali.issue.url} target="_blank" rel="noreferrer">
                    {ali.issue.id}
                  </a>
                </div>
              ) : null}
              {ali.pr ? (
                <div>
                  <a href={ali.pr.url} target="_blank" rel="noreferrer">
                    PR #{ali.pr.numero}
                  </a>
                </div>
              ) : null}
              <div className="n-aviso">
                {ali.recado
                  ? `último recado: ${ali.recado}`
                  : `recados 24h (casa do Lucas): ${dados?.lucas.recados_24h ?? 0}`}
              </div>
            </>
          ) : (
            <>
              <strong>Chefe (orquestrador)</strong>
              <div>fila: {dados?.fila ?? 0}</div>
            </>
          )}
          <button type="button" className="n-btn" onClick={onFechar}>
            fechar
          </button>
        </div>
      )}
    </div>
  );
}

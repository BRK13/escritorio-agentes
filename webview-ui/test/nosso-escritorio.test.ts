import { describe, expect, it } from 'vitest';

import {
  aliadosCompletos,
  diffEventos,
  energia,
  estadoAliado,
  formatarReais,
  NOMES_ALIADOS,
  normalizar,
  totalVendasCentavos,
} from '../src/nosso/escritorio.js';

const base = () => normalizar({});
const com = (p: object) => ({ ...base(), ...p });

describe('nosso/escritorio', () => {
  it('json_indisponivel: normalizar tolera lixo e devolve tudo vazio', () => {
    for (const lixo of [null, undefined, 'x', 3, [], { agentes: 'x', lucas: 7 }]) {
      const e = normalizar(lixo);
      expect(e.agentes).toEqual([]);
      expect(e.trem).toBeNull();
      expect(e.lucas.recados_24h).toBe(0);
      expect(e.aliados).toEqual([]);
    }
  });

  it('primeira leitura não dispara evento', () => {
    const e = diffEventos(
      null,
      com({ vendas_hoje: [{ produto: 'pix', valor_centavos: 100, em: 'a' }] }),
    );
    expect(e.vendasNovas).toEqual([]);
    expect(e.tremPartiu).toBe(false);
  });

  it('trem_parte_quando_partiu_em_muda', () => {
    const a = com({ trem: { pr: 1, vagoes: 2, ci: 'verde', partiu_em: 't1' } });
    expect(
      diffEventos(a, com({ trem: { pr: 1, vagoes: 2, ci: 'verde', partiu_em: 't1' } })).tremPartiu,
    ).toBe(false);
    expect(
      diffEventos(a, com({ trem: { pr: 2, vagoes: 0, ci: 'verde', partiu_em: 't2' } })).tremPartiu,
    ).toBe(true);
  });

  it('fogo só na transição para vermelho', () => {
    const verde = com({ trem: { pr: 1, vagoes: 1, ci: 'verde', partiu_em: null } });
    const verm = com({ trem: { pr: 1, vagoes: 1, ci: 'vermelho', partiu_em: null } });
    expect(diffEventos(verde, verm).tremIncendio).toBe(true);
    expect(diffEventos(verm, verm).tremIncendio).toBe(false);
  });

  it('moeda_por_venda_nova_sem_repetir', () => {
    const v1 = { produto: 'pix', valor_centavos: 5000, em: '2026-12-01T10:00:00Z' };
    const v2 = { produto: 'stripe', valor_centavos: 9000, em: '2026-12-01T11:00:00Z' };
    const a = com({ vendas_hoje: [v1] });
    const b = com({ vendas_hoje: [v1, v2] });
    expect(diffEventos(a, b).vendasNovas).toEqual([v2]);
    expect(diffEventos(b, b).vendasNovas).toEqual([]);
    expect(totalVendasCentavos(b.vendas_hoje)).toBe(14000);
  });

  it('sirene_some_quando_alerta_resolvido', () => {
    const al = { id: 'x', titulo: 'coleta', desde: '2026-12-01' };
    const e = diffEventos(com({ alertas: [al] }), com({ alertas: [] }));
    expect(e.alertasResolvidos).toEqual(['x']);
    expect(diffEventos(com({ alertas: [] }), com({ alertas: [al] })).alertasNovos).toEqual([al]);
  });

  it('recado novo só quando o contador sobe', () => {
    const l = (n: number) => com({ lucas: { recados_24h: n, prs_abertos: 0 } });
    expect(diffEventos(l(1), l(2)).recadoNovo).toBe(true);
    expect(diffEventos(l(2), l(1)).recadoNovo).toBe(false);
  });

  it('aliado cochila depois de 30 min sem status', () => {
    const agora = new Date('2026-12-01T12:00:00Z');
    expect(estadoAliado({ estado: 'trabalhando', em: '2026-12-01T11:45:00Z' }, agora)).toBe(
      'trabalhando',
    );
    expect(estadoAliado({ estado: 'trabalhando', em: '2026-12-01T11:20:00Z' }, agora)).toBe(
      'cochilando',
    );
    expect(estadoAliado({ estado: 'trabalhando', em: null }, agora)).toBe('cochilando');
    expect(estadoAliado({ estado: 'qualquer', em: '2026-12-01T11:59:00Z' }, agora)).toBe('parado');
  });

  it('aliadosCompletos devolve os 11 nomes, na ordem, mesmo sem status', () => {
    const r = aliadosCompletos([{ agente: 'Hermes', estado: 'trabalhando', em: 'x' }]);
    expect(r.map((a) => a.agente)).toEqual([...NOMES_ALIADOS]);
    expect(r).toHaveLength(11);
    expect(r[2].estado).toBe('trabalhando');
  });

  it('energia = 100 - usado, limitada', () => {
    expect(energia(30)).toBe(70);
    expect(energia(130)).toBe(0);
    expect(energia(null)).toBeNull();
    expect(formatarReais(12345)).toContain('123,45');
  });
});

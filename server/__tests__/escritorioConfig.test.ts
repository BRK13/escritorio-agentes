import { describe, expect, it } from 'vitest';

import { identificar, lerConfigEscritorio } from '../src/escritorio/config.js';

const ENV = {
  ESCRITORIO_MODO: 'humano',
  ESCRITORIO_PESSOAS: 'B@x.test=Bruno:Bruno, l@x.test=Lucas:Lucas,lixo',
  ESCRITORIO_JITSI_PREFIXO: 'abcdef123456',
};
const c = lerConfigEscritorio(ENV)!;

describe('lerConfigEscritorio', () => {
  it('desligado sem ESCRITORIO_MODO=humano', () => expect(lerConfigEscritorio({})).toBeNull());

  it('lê pessoas, cabeçalho padrão e prefixo', () => {
    expect(c.pessoas.get('b@x.test')).toEqual({ n: 0, nome: 'Bruno', sala: 'Bruno' });
    expect(c.pessoas.get('l@x.test')).toEqual({ n: 1, nome: 'Lucas', sala: 'Lucas' });
    expect(c.pessoas.size).toBe(2);
    expect(c.cabecalho).toBe('x-kronos-usuario');
    expect(c.prefixo).toBe('abcdef123456');
    expect(c.identidadeTeste).toBe(false);
    expect(c.layout).toBeNull();
  });

  it('prefixo ausente vira aleatório não vazio; inválido lança', () => {
    expect(lerConfigEscritorio({ ...ENV, ESCRITORIO_JITSI_PREFIXO: undefined })!.prefixo).toMatch(
      /^[a-f0-9]{16}$/,
    );
    expect(() => lerConfigEscritorio({ ...ENV, ESCRITORIO_JITSI_PREFIXO: 'curto' })).toThrow();
  });
});

describe('identificar', () => {
  it('identifica pelo cabeçalho, sem diferenciar maiúscula', () =>
    expect(identificar(c, { headers: { 'x-kronos-usuario': ' L@X.test ' } })?.nome).toBe('Lucas'));

  it('sem cabeçalho, e-mail desconhecido ou cabeçalho em lista: null', () => {
    expect(identificar(c, { headers: {} })).toBeNull();
    expect(identificar(c, { headers: { 'x-kronos-usuario': 'z@x.test' } })).toBeNull();
    expect(identificar(c, { headers: { 'x-kronos-usuario': ['b@x.test'] } })).toBeNull();
  });

  it('?pessoa= só vale com ESCRITORIO_IDENTIDADE_TESTE=1 e Host loopback', () => {
    const t = lerConfigEscritorio({ ...ENV, ESCRITORIO_IDENTIDADE_TESTE: '1' })!;
    const url = '/ws/presenca?pessoa=b@x.test';
    expect(identificar(t, { headers: { host: 'localhost:3190' }, url })?.nome).toBe('Bruno');
    expect(identificar(t, { headers: { host: '[::1]:3190' }, url })?.nome).toBe('Bruno');
    expect(identificar(t, { headers: { host: 'painel.krohnos.com' }, url })).toBeNull();
    expect(identificar(c, { headers: { host: 'localhost:3190' }, url })).toBeNull();
  });

  it('cabeçalho desconhecido não cai no modo teste', () => {
    const t = lerConfigEscritorio({ ...ENV, ESCRITORIO_IDENTIDADE_TESTE: '1' })!;
    expect(
      identificar(t, {
        headers: { host: 'localhost', 'x-kronos-usuario': 'z@x.test' },
        url: '/ws/presenca?pessoa=b@x.test',
      }),
    ).toBeNull();
  });
});

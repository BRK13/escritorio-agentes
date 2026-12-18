import { describe, expect, it } from 'vitest';

import { identificar, lerConfigEscritorio } from '../src/escritorio/config.js';

const ENV = {
  ESCRITORIO_MODO: 'humano',
  ESCRITORIO_PESSOAS: 'B@x.test=Bruno:Bruno, l@x.test=Lucas:Lucas:2,lixo,y@x.test=Yo:Yo:abc',
  ESCRITORIO_MEET_URL: 'https://meet.google.com/abc-defg-hij',
};
const c = lerConfigEscritorio(ENV)!;

describe('lerConfigEscritorio', () => {
  it('desligado sem ESCRITORIO_MODO=humano', () => expect(lerConfigEscritorio({})).toBeNull());

  it('lê pessoas, cabeçalho padrão e link do Meet', () => {
    expect(c.pessoas.get('b@x.test')).toEqual({ n: 0, nome: 'Bruno', sala: 'Bruno', boneco: 0 });
    expect(c.pessoas.get('l@x.test')).toEqual({ n: 1, nome: 'Lucas', sala: 'Lucas', boneco: 2 });
    expect(c.pessoas.get('y@x.test')!.boneco).toBe(2); // inválido cai no n
    expect(c.pessoas.size).toBe(3);
    expect(c.cabecalho).toBe('x-kronos-usuario');
    expect(c.meet).toBe('https://meet.google.com/abc-defg-hij');
    expect(c.identidadeTeste).toBe(false);
    expect(c.layout).toBeNull();
  });

  it('link ausente vira vazio; fora do meet.google.com lança', () => {
    expect(lerConfigEscritorio({ ...ENV, ESCRITORIO_MEET_URL: undefined })!.meet).toBe('');
    for (const ruim of [
      'javascript:alert(1)',
      'http://meet.google.com/abc',
      'https://meet.psiporai.com/x',
    ])
      expect(() => lerConfigEscritorio({ ...ENV, ESCRITORIO_MEET_URL: ruim })).toThrow();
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

  it('pessoas com índices exclusivos: Bruno 0, Lucas 5', () => {
    const t = lerConfigEscritorio({
      ESCRITORIO_MODO: 'humano',
      ESCRITORIO_PESSOAS: 'b@x.test=Bruno:Bruno:0,l@x.test=Lucas:Lucas:5',
    })!;
    expect(t.pessoas.get('b@x.test')?.boneco).toBe(0);
    expect(t.pessoas.get('l@x.test')?.boneco).toBe(5);
  });
});

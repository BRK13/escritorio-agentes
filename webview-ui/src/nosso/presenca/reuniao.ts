// Reunião no Google Meet. O Meet não entra em iframe, então abre numa aba própria; mic e vídeo ficam nos controles do Meet.

const ALVO = 'escritorio-meet'; // aba nomeada: abrir de novo cai na mesma aba

export type Abrir = (url: string, alvo: string) => Window | null;

export class Reuniao {
  private janela: Window | null = null;
  private perto = false;
  private readonly abrir: Abrir;

  constructor(abrir: Abrir = (url, alvo) => window.open(url, alvo)) {
    this.abrir = abrir;
  }

  get aberta(): boolean {
    return this.janela !== null && !this.janela.closed;
  }

  /** Abre sozinho só ao chegar perto e com a aba fechada. Sem clique o navegador pode bloquear: aí fica o botão. */
  sincronizar(perto: boolean, url: string): void {
    if (perto && !this.perto && url && !this.aberta) this.entrar(url);
    this.perto = perto;
  }

  /** Botão "Entrar na reunião". Com a aba aberta só a traz para a frente: abrir de novo recarregaria o Meet e derrubaria a chamada. */
  entrar(url: string): void {
    if (this.janela && !this.janela.closed) {
      this.janela.focus();
      return;
    }
    this.janela = this.abrir(url, ALVO);
  }
}

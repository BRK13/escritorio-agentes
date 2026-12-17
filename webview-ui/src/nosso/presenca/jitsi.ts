export const DOMINIO_JITSI = 'meet.psiporai.com';
/** Brief do gerente: mic e vídeo ligam ao encontrar (o guia do designer dizia desligados). */
export const INICIA_LIGADO = true;

export interface ApiJitsi {
  executeCommand(cmd: string): void;
  addListener(ev: string, f: (p: { muted: boolean }) => void): void;
  dispose(): void;
}

export type FabricaJitsi = (o: {
  sala: string;
  nome: string;
  mic: boolean;
  video: boolean;
  parentNode: unknown;
}) => Promise<ApiJitsi>;

/** Entra e sai da sala Jitsi conforme a proximidade e guarda a preferência de mic/vídeo. */
export class Chamada {
  mic = INICIA_LIGADO;
  video = INICIA_LIGADO;
  /** sala em que a api está viva (null enquanto carrega ou fora de chamada) */
  sala: string | null = null;
  private alvo: string | null = null;
  private vez = 0;
  private api: ApiJitsi | null = null;
  private readonly fabrica: FabricaJitsi;
  private readonly aoMudar: () => void;

  constructor(fabrica: FabricaJitsi, aoMudar: () => void) {
    this.fabrica = fabrica;
    this.aoMudar = aoMudar;
  }

  async sincronizar(sala: string | null, nome: string, parentNode: unknown): Promise<void> {
    if (sala === this.alvo) return;
    this.alvo = sala;
    const vez = ++this.vez;
    this.descartar();
    if (sala === null) return;
    let api: ApiJitsi;
    try {
      api = await this.fabrica({ sala, nome, mic: this.mic, video: this.video, parentNode });
    } catch {
      // script bloqueado ou rede: o mapa segue e a próxima sincronização tenta de novo
      if (vez === this.vez) this.alvo = null;
      return;
    }
    // saiu ou trocou de sala enquanto carregava: não pode sobrar iframe com câmera ligada
    if (vez !== this.vez) {
      api.dispose();
      return;
    }
    this.api = api;
    api.addListener('audioMuteStatusChanged', ({ muted }) => this.doEvento(api, 'mic', !muted));
    api.addListener('videoMuteStatusChanged', ({ muted }) => this.doEvento(api, 'video', !muted));
    this.sala = sala;
    this.aoMudar();
  }

  alternarMic(): void {
    if (this.api) this.api.executeCommand('toggleAudio');
    else this.guardar('mic', !this.mic);
  }

  alternarVideo(): void {
    if (this.api) this.api.executeCommand('toggleVideo');
    else this.guardar('video', !this.video);
  }

  private doEvento(api: ApiJitsi, campo: 'mic' | 'video', ligado: boolean): void {
    if (api === this.api) this.guardar(campo, ligado);
  }

  private guardar(campo: 'mic' | 'video', ligado: boolean): void {
    this[campo] = ligado;
    this.aoMudar();
  }

  private descartar(): void {
    if (!this.api) return;
    this.api.dispose();
    this.api = null;
    this.sala = null;
    this.aoMudar();
  }
}

declare const JitsiMeetExternalAPI: new (
  dominio: string,
  opcoes: Record<string, unknown>,
) => ApiJitsi;

let carregando: Promise<void> | null = null;

function carregarScript(): Promise<void> {
  carregando ??= new Promise<void>((resolver, rejeitar) => {
    const s = document.createElement('script');
    s.src = `https://${DOMINIO_JITSI}/external_api.js`;
    s.onload = () => resolver();
    s.onerror = () => {
      s.remove();
      carregando = null;
      rejeitar(new Error('external_api.js não carregou'));
    };
    document.head.appendChild(s);
  });
  return carregando;
}

export const fabricaJitsi: FabricaJitsi = async ({ sala, nome, mic, video, parentNode }) => {
  await carregarScript();
  return new JitsiMeetExternalAPI(DOMINIO_JITSI, {
    roomName: sala,
    parentNode,
    width: '100%',
    height: '100%',
    userInfo: { displayName: nome },
    configOverwrite: {
      startWithAudioMuted: !mic,
      startWithVideoMuted: !video,
      prejoinPageEnabled: false,
      prejoinConfig: { enabled: false },
      disableDeepLinking: true,
      toolbarButtons: [],
    },
    interfaceConfigOverwrite: { SHOW_JITSI_WATERMARK: false },
  });
};

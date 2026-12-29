// Discord Rich Presence: que el perfil del jugador diga "Jugando AntraxCraft" mientras juega.
// Habla directamente con la app de Discord por su canal local (named pipe), sin dependencias.
// Si Discord no está abierto, o DISCORD_APP_ID está vacío, no hace nada ni muestra errores.
import { connect, type Socket } from 'node:net';
import { randomUUID } from 'node:crypto';

// ID de tu aplicación de Discord: https://discord.com/developers/applications → tu aplicación → "Application ID".
// El NOMBRE de esa aplicación es lo que Discord muestra como "Jugando a …". Mientras esté vacío, la función queda desactivada.
export const DISCORD_APP_ID: string = '1569197286028869674';

const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };

export interface PresenceActivity {
  details: string;
  state?: string;
  startTimestamp?: number; // milisegundos desde 1970
  largeImage?: string;     // nombre de un "Art Asset" subido a la aplicación en el portal de Discord
  largeText?: string;
  buttons?: { label: string; url: string }[];
}

const encode = (op: number, payload: unknown) => {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(json.length, 4);
  return Buffer.concat([head, json]);
};

export class DiscordPresence {
  private socket: Socket | null = null;
  private ready = false;

  constructor(
    private appId: string,
    private pipePath: (i: number) => string = (i) => `\\\\?\\pipe\\discord-ipc-${i}`,
    private readyTimeoutMs = 3000
  ) {}

  get connected() { return this.ready; }

  /** Intenta conectar con Discord (prueba los canales 0 a 9). Devuelve true si quedó listo. */
  async start(): Promise<boolean> {
    this.stop();
    if (!this.appId) return false;
    for (let i = 0; i < 10; i++) if (await this.tryPipe(i)) return true;
    return false;
  }

  private tryPipe(i: number): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = connect(this.pipePath(i));
      let buf = Buffer.alloc(0);
      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) { this.socket = socket; this.ready = true; } else socket.destroy();
        resolve(ok);
      };
      const timer = setTimeout(() => settle(false), this.readyTimeoutMs);
      socket.on('error', () => settle(false));
      socket.on('close', () => { if (this.socket === socket) { this.socket = null; this.ready = false; } settle(false); });
      socket.on('connect', () => socket.write(encode(OP.HANDSHAKE, { v: 1, client_id: this.appId })));
      socket.on('data', (chunk) => {
        buf = Buffer.concat([buf, Buffer.from(chunk)]);
        while (buf.length >= 8) {
          const op = buf.readInt32LE(0), len = buf.readInt32LE(4);
          if (len < 0 || len > 1_000_000) return settle(false);
          if (buf.length < 8 + len) return;
          let msg: { evt?: string } | null = null;
          try { msg = JSON.parse(buf.toString('utf8', 8, 8 + len)); } catch { /* mensaje ilegible: se ignora */ }
          buf = buf.subarray(8 + len);
          if (op === OP.PING) socket.write(encode(OP.PONG, msg ?? {}));
          else if (op === OP.CLOSE) settle(false);
          else if (op === OP.FRAME && msg?.evt === 'READY') settle(true);
          else if (op === OP.FRAME && msg?.evt === 'ERROR') settle(false);
        }
      });
    });
  }

  /** Muestra la actividad; con null la borra. No hace nada si no hay conexión. */
  setActivity(a: PresenceActivity | null) {
    if (!this.ready || !this.socket) return;
    const args: Record<string, unknown> = { pid: process.pid };
    if (a) {
      args.activity = {
        details: a.details,
        state: a.state,
        timestamps: a.startTimestamp ? { start: a.startTimestamp } : undefined,
        assets: a.largeImage ? { large_image: a.largeImage, large_text: a.largeText } : undefined,
        buttons: a.buttons?.slice(0, 2)
      };
    }
    this.socket.write(encode(OP.FRAME, { cmd: 'SET_ACTIVITY', args, nonce: randomUUID() }));
  }

  stop() {
    this.ready = false;
    this.socket?.destroy();
    this.socket = null;
  }
}

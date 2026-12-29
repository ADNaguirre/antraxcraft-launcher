// Consulta el estado de un servidor de Minecraft con el protocolo "Server List Ping" (TCP, sin dependencias):
// jugadores conectados, nombres (si el servidor los muestra) y ping real (ida y vuelta).
import { createConnection } from 'node:net';

export interface ServerStatus { online: boolean; players?: number; max?: number; version?: string; latencyMs?: number; sample?: string[] }

function varInt(value: number): Buffer {
  const out: number[] = [];
  let v = value >>> 0;
  do { let b = v & 0x7f; v >>>= 7; if (v !== 0) b |= 0x80; out.push(b); } while (v !== 0);
  return Buffer.from(out);
}
function readVarInt(buf: Buffer, offset: number): { value: number; size: number } | null {
  let value = 0, size = 0;
  for (;;) {
    if (offset + size >= buf.length) return null; // faltan datos
    const b = buf[offset + size];
    value |= (b & 0x7f) << (7 * size);
    size++;
    if ((b & 0x80) === 0) return { value, size };
    if (size >= 5) throw new Error('VarInt demasiado largo');
  }
}
const packet = (id: number, payload: Buffer) => {
  const body = Buffer.concat([varInt(id), payload]);
  return Buffer.concat([varInt(body.length), body]);
};
const mcString = (s: string) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([varInt(b.length), b]); };

// Los nombres los controla el servidor: se limpian códigos de color (§x), se acortan y se limita la cantidad.
function cleanNames(sample: unknown): string[] {
  if (!Array.isArray(sample)) return [];
  const names = sample
    .map((p) => (typeof p?.name === 'string' ? p.name.replace(/§./g, '').trim().slice(0, 24) : ''))
    .filter((n) => n.length > 0);
  return [...new Set(names)].slice(0, 12);
}

export function pingServer(host: string, port: number, timeoutMs = 5000): Promise<ServerStatus> {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = createConnection({ host, port });
    let data = Buffer.alloc(0);
    let done = false;
    let result: ServerStatus | null = null; // estado ya recibido; falta el pong para medir el ping
    let pingSentAt = 0;
    let fallback: NodeJS.Timeout | undefined;
    const finish = (r: ServerStatus) => { if (done) return; done = true; if (fallback) clearTimeout(fallback); socket.destroy(); resolve(r); };

    socket.setTimeout(timeoutMs, () => finish(result ?? { online: false }));
    socket.on('error', () => finish(result ?? { online: false }));
    socket.on('close', () => finish(result ?? { online: false }));
    socket.on('connect', () => {
      const p = Buffer.alloc(2); p.writeUInt16BE(port);
      socket.write(packet(0x00, Buffer.concat([varInt(767), mcString(host), p, varInt(1)]))); // handshake -> estado
      socket.write(packet(0x00, Buffer.alloc(0)));                                           // petición de estado
    });
    socket.on('data', (chunk) => {
      data = Buffer.concat([data, Buffer.from(chunk)]);
      if (data.length > 2_000_000) return finish(result ?? { online: false });
      try {
        if (result === null) {
          const len = readVarInt(data, 0);
          if (!len || data.length < len.size + len.value) return;           // paquete incompleto
          const id = readVarInt(data, len.size);
          if (!id || id.value !== 0) return finish({ online: false });
          const strLen = readVarInt(data, len.size + id.size);
          if (!strLen) return;
          const start = len.size + id.size + strLen.size;
          if (data.length < start + strLen.value) return;
          const json = JSON.parse(data.toString('utf8', start, start + strLen.value));
          result = {
            online: true,
            players: typeof json?.players?.online === 'number' ? json.players.online : undefined,
            max: typeof json?.players?.max === 'number' ? json.players.max : undefined,
            version: typeof json?.version?.name === 'string' ? json.version.name : undefined,
            sample: cleanNames(json?.players?.sample),
            latencyMs: Date.now() - started // provisional, por si el servidor no responde al ping
          };
          data = data.subarray(len.size + len.value);
          pingSentAt = Date.now();
          socket.write(packet(0x01, Buffer.alloc(8)));                      // ping
          fallback = setTimeout(() => finish(result!), 1500);               // sin pong: se queda con el ping provisional
        }
        const len = readVarInt(data, 0);
        if (!len || data.length < len.size + len.value) return;
        const id = readVarInt(data, len.size);
        finish(id && id.value === 1 ? { ...result, latencyMs: Date.now() - pingSentAt } : result);
      } catch { finish(result ?? { online: false }); }
    });
  });
}

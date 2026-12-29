// Lector/escritor NBT mínimo (sin compresión) para editar servers.dat sin dañar los datos existentes.
// Los strings se tratan como bytes latin1 para conservar tal cual el "UTF-8 modificado" de Java.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface NbtList { itemType: number; items: NbtValue[] }
export type NbtCompound = Map<string, { type: number; value: NbtValue }>;
export type NbtValue = number | bigint | string | Buffer | number[] | bigint[] | NbtList | NbtCompound;

class Reader {
  pos = 0;
  constructor(private buf: Buffer) {}
  i8() { const v = this.buf.readInt8(this.pos); this.pos += 1; return v; }
  u8() { const v = this.buf.readUInt8(this.pos); this.pos += 1; return v; }
  i16() { const v = this.buf.readInt16BE(this.pos); this.pos += 2; return v; }
  i32() { const v = this.buf.readInt32BE(this.pos); this.pos += 4; return v; }
  i64() { const v = this.buf.readBigInt64BE(this.pos); this.pos += 8; return v; }
  f32() { const v = this.buf.readFloatBE(this.pos); this.pos += 4; return v; }
  f64() { const v = this.buf.readDoubleBE(this.pos); this.pos += 8; return v; }
  str() {
    const len = this.buf.readUInt16BE(this.pos); this.pos += 2;
    if (this.pos + len > this.buf.length) throw new Error('NBT truncado');
    const s = this.buf.toString('latin1', this.pos, this.pos + len); this.pos += len; return s;
  }
  bytes(n: number) {
    if (n < 0 || this.pos + n > this.buf.length) throw new Error('NBT truncado');
    const b = Buffer.from(this.buf.subarray(this.pos, this.pos + n)); this.pos += n; return b;
  }
}

function readPayload(r: Reader, type: number, depth = 0): NbtValue {
  if (depth > 64) throw new Error('NBT demasiado profundo');
  switch (type) {
    case 1: return r.i8();
    case 2: return r.i16();
    case 3: return r.i32();
    case 4: return r.i64();
    case 5: return r.f32();
    case 6: return r.f64();
    case 7: return r.bytes(r.i32());
    case 8: return r.str();
    case 9: {
      const itemType = r.u8(); const n = r.i32();
      if (n < 0) throw new Error('Lista NBT inválida');
      const items: NbtValue[] = [];
      for (let i = 0; i < n; i++) items.push(readPayload(r, itemType, depth + 1));
      return { itemType, items };
    }
    case 10: {
      const map: NbtCompound = new Map();
      for (;;) {
        const t = r.u8();
        if (t === 0) break;
        const name = r.str();
        map.set(name, { type: t, value: readPayload(r, t, depth + 1) });
      }
      return map;
    }
    case 11: { const n = r.i32(); const a: number[] = []; for (let i = 0; i < n; i++) a.push(r.i32()); return a; }
    case 12: { const n = r.i32(); const a: bigint[] = []; for (let i = 0; i < n; i++) a.push(r.i64()); return a; }
    default: throw new Error(`Tipo NBT desconocido: ${type}`);
  }
}

function writeStr(out: Buffer[], s: string) {
  const b = Buffer.from(s, 'latin1');
  const h = Buffer.alloc(2); h.writeUInt16BE(b.length); out.push(h, b);
}
function num(out: Buffer[], size: number, fn: (b: Buffer) => void) { const b = Buffer.alloc(size); fn(b); out.push(b); }

function writePayload(out: Buffer[], type: number, v: NbtValue) {
  switch (type) {
    case 1: num(out, 1, (b) => b.writeInt8(v as number)); break;
    case 2: num(out, 2, (b) => b.writeInt16BE(v as number)); break;
    case 3: num(out, 4, (b) => b.writeInt32BE(v as number)); break;
    case 4: num(out, 8, (b) => b.writeBigInt64BE(v as bigint)); break;
    case 5: num(out, 4, (b) => b.writeFloatBE(v as number)); break;
    case 6: num(out, 8, (b) => b.writeDoubleBE(v as number)); break;
    case 7: { const buf = v as Buffer; num(out, 4, (b) => b.writeInt32BE(buf.length)); out.push(buf); break; }
    case 8: writeStr(out, v as string); break;
    case 9: {
      const l = v as NbtList;
      num(out, 1, (b) => b.writeUInt8(l.itemType));
      num(out, 4, (b) => b.writeInt32BE(l.items.length));
      for (const it of l.items) writePayload(out, l.itemType, it);
      break;
    }
    case 10: {
      for (const [name, e] of v as NbtCompound) {
        num(out, 1, (b) => b.writeUInt8(e.type)); writeStr(out, name); writePayload(out, e.type, e.value);
      }
      num(out, 1, (b) => b.writeUInt8(0));
      break;
    }
    case 11: { const a = v as number[]; num(out, 4, (b) => b.writeInt32BE(a.length)); for (const x of a) num(out, 4, (b) => b.writeInt32BE(x)); break; }
    case 12: { const a = v as bigint[]; num(out, 4, (b) => b.writeInt32BE(a.length)); for (const x of a) num(out, 8, (b) => b.writeBigInt64BE(x)); break; }
    default: throw new Error(`Tipo NBT desconocido: ${type}`);
  }
}

export function parseNbt(buf: Buffer): { name: string; root: NbtCompound } {
  const r = new Reader(buf);
  if (r.u8() !== 10) throw new Error('La raíz NBT no es un compound');
  const name = r.str();
  return { name, root: readPayload(r, 10) as NbtCompound };
}
export function serializeNbt(name: string, root: NbtCompound): Buffer {
  const out: Buffer[] = [Buffer.from([10])];
  writeStr(out, name); writePayload(out, 10, root);
  return Buffer.concat(out);
}

function newEntry(name: string, ip: string): NbtCompound {
  return new Map([
    ['ip', { type: 8, value: ip }],
    ['name', { type: 8, value: name }]
  ]);
}

/** Añade el servidor a servers.dat sin tocar los demás. Devuelve true si modificó el archivo. */
export async function ensureServerEntry(file: string, name: string, ip: string): Promise<boolean> {
  let name0 = '';
  let root: NbtCompound = new Map();
  let existed = true;
  try {
    const parsed = parseNbt(await readFile(file));
    name0 = parsed.name; root = parsed.root;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') existed = false;
    else throw e; // archivo ilegible: no se toca
  }

  let entry = root.get('servers');
  if (!entry || entry.type !== 9) {
    entry = { type: 9, value: { itemType: 10, items: [] } };
    root.set('servers', entry);
  }
  const list = entry.value as NbtList;
  if (list.itemType !== 10) { list.itemType = 10; list.items = []; } // lista vacía con tipo 0

  const wanted = ip.toLowerCase();
  const host = wanted.split(':')[0];
  const found = list.items.find((it) => {
    const e = (it as NbtCompound).get('ip');
    return e && typeof e.value === 'string' && e.value.toLowerCase() === wanted;
  }) as NbtCompound | undefined;

  if (found) {
    // El servidor ya está en la lista. Solo se corrige el nombre si quedó como la IP (o vacío);
    // si el jugador le puso otro nombre, se respeta.
    const current = found.get('name');
    const currentName = current && typeof current.value === 'string' ? current.value.trim().toLowerCase() : '';
    if (currentName !== '' && currentName !== wanted && currentName !== host) return false;
    found.set('name', { type: 8, value: name });
  } else {
    list.items.unshift(newEntry(name, ip));
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, serializeNbt(name0, root));
  return existed || true;
}

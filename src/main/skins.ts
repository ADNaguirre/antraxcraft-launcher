// Selector de skins: biblioteca local de PNG + cambio de skin en la cuenta de Minecraft (API de Mojang).
// El token de la cuenta NUNCA sale del proceso principal: la interfaz solo recibe imágenes y mensajes.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { friendlyError } from './errors';

export type Variant = 'classic' | 'slim';
export interface SkinEntry { id: string; name: string; variant: Variant; sha1: string; addedAt: number }
export class SkinError extends Error {}

const MAX_SKINS = 40;
export const MAX_SKIN_BYTES = 100_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Una skin válida es un PNG de 64×64 (o 64×32, formato antiguo). Se lee solo la cabecera. */
export function validateSkinPng(buf: Buffer): { ok: true } | { ok: false; message: string } {
  if (buf.length > MAX_SKIN_BYTES) return { ok: false, message: 'La imagen pesa demasiado para ser una skin.' };
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE) || buf.subarray(12, 16).toString('ascii') !== 'IHDR')
    return { ok: false, message: 'El archivo no es una imagen PNG.' };
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (w !== 64 || (h !== 64 && h !== 32))
    return { ok: false, message: `Una skin debe medir 64×64 píxeles (la imagen mide ${w}×${h}).` };
  return { ok: true };
}

const cleanName = (name: string) => name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 32) || 'Skin';
const isVariant = (v: unknown): v is Variant => v === 'classic' || v === 'slim';

export class SkinLibrary {
  constructor(private dir: string) {}
  private get indexFile() { return join(this.dir, 'index.json'); }

  async list(): Promise<SkinEntry[]> {
    try {
      const raw = JSON.parse(await readFile(this.indexFile, 'utf-8'));
      return (Array.isArray(raw?.skins) ? raw.skins : []).filter((e: SkinEntry) =>
        e && typeof e.id === 'string' && ID_RE.test(e.id) && typeof e.name === 'string' && isVariant(e.variant));
    } catch { return []; }
  }

  private async save(entries: SkinEntry[]) {
    await mkdir(this.dir, { recursive: true });
    const tmp = `${this.indexFile}.tmp`;
    await writeFile(tmp, JSON.stringify({ skins: entries }), 'utf-8');
    await rename(tmp, this.indexFile);
  }

  /** Agrega una skin. Si ya existe la misma imagen, devuelve la existente (duplicate = true). */
  async add(name: string, variant: Variant, png: Buffer): Promise<{ entry: SkinEntry; duplicate: boolean }> {
    const check = validateSkinPng(png);
    if (!check.ok) throw new SkinError(check.message);
    const entries = await this.list();
    const sha1 = createHash('sha1').update(png).digest('hex');
    const existing = entries.find((e) => e.sha1 === sha1);
    if (existing) return { entry: existing, duplicate: true };
    if (entries.length >= MAX_SKINS) throw new SkinError(`Tu biblioteca está llena (${MAX_SKINS} skins). Elimina alguna para agregar otra.`);
    const entry: SkinEntry = { id: randomUUID(), name: cleanName(name), variant: isVariant(variant) ? variant : 'classic', sha1, addedAt: Date.now() };
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, `${entry.id}.png`), png);
    await this.save([entry, ...entries]); // la más nueva primero
    return { entry, duplicate: false };
  }

  async get(id: string): Promise<SkinEntry> {
    const entry = (await this.list()).find((e) => e.id === id);
    if (!entry) throw new SkinError('No encontré esa skin en tu biblioteca.');
    return entry;
  }

  async read(id: string): Promise<Buffer> {
    await this.get(id); // valida el id contra el índice (evita rutas inventadas)
    try { return await readFile(join(this.dir, `${id}.png`)); }
    catch { throw new SkinError('El archivo de esa skin ya no existe.'); }
  }

  async remove(id: string) {
    const entries = await this.list();
    if (!entries.some((e) => e.id === id)) return;
    await rm(join(this.dir, `${id}.png`), { force: true });
    await this.save(entries.filter((e) => e.id !== id));
  }

  async setVariant(id: string, variant: Variant) {
    if (!isVariant(variant)) throw new SkinError('Modelo de skin no válido.');
    const entries = await this.list();
    if (!entries.some((e) => e.id === id)) throw new SkinError('No encontré esa skin en tu biblioteca.');
    await this.save(entries.map((e) => (e.id === id ? { ...e, variant } : e)));
  }
}

// ---------- Token de Minecraft ----------
// No conozco el nombre exacto del campo del token en la cuenta de EML Lib, así que se busca por contenido:
// el token de Minecraft es un JWT emitido por "authentication" (con perfiles "mc").
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
function decodeJwt(token: string): Record<string, unknown> | null {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); } catch { return null; }
}
function collectStrings(v: unknown, depth: number, out: string[]) {
  if (typeof v === 'string') out.push(v);
  else if (depth > 0 && v && typeof v === 'object') for (const x of Object.values(v)) collectStrings(x, depth - 1, out);
}

/** Devuelve el token de Minecraft vigente de la cuenta, o null si no hay (o ya venció). */
export function findMinecraftToken(account: unknown, now = Date.now()): string | null {
  const strings: string[] = [];
  collectStrings(account, 3, strings);
  let best: { token: string; exp: number } | null = null;
  for (const s of new Set(strings)) {
    if (!JWT_RE.test(s)) continue;
    const p = decodeJwt(s);
    if (!p) continue;
    const profiles = p.profiles;
    const isMinecraft = p.iss === 'authentication' || (profiles && typeof profiles === 'object' && 'mc' in (profiles as object)) || Array.isArray(p.pfd);
    if (!isMinecraft) continue;
    const exp = typeof p.exp === 'number' ? p.exp * 1000 : Infinity;
    if (exp <= now + 60_000) continue; // vencido o a punto de vencer
    if (!best || exp > best.exp) best = { token: s, exp };
  }
  return best?.token ?? null;
}

/** Solo NOMBRES de campos (nunca valores), para diagnosticar si el token no aparece. */
export function describeAccountKeys(account: unknown, depth = 2, prefix = ''): string {
  if (!account || typeof account !== 'object') return '';
  const out: string[] = [];
  for (const [k, v] of Object.entries(account)) {
    if (v && typeof v === 'object' && depth > 0) out.push(describeAccountKeys(v, depth - 1, `${prefix}${k}.`));
    else out.push(`${prefix}${k}`);
  }
  return out.filter(Boolean).join(', ');
}

// ---------- API de Mojang ----------
export class SkinApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export interface MojangProfile { id: string; name: string; skin: { url: string; variant: Variant } | null }

export class MojangApi {
  // Mojang sirve las texturas de skin SOLO desde textures.minecraft.net, a veces por http (nunca https
  // obligatorio): es un servidor de archivos estáticos sin nada sensible, así que no exigimos el esquema,
  // pero sí el dominio exacto, para no descargar nunca de un servidor ajeno.
  constructor(
    private base = 'https://api.minecraftservices.com',
    private textureHost: RegExp = /^textures\.minecraft\.net$/i,
    private timeoutMs = 15_000
  ) {}

  private async request(path: string, init: RequestInit & { headers: Record<string, string> }): Promise<Response> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.base}${path}`, { ...init, signal: ctl.signal });
      if (!res.ok) throw new SkinApiError(res.status, `HTTP ${res.status}`);
      return res;
    } finally { clearTimeout(timer); }
  }

  async getProfile(token: string): Promise<MojangProfile> {
    const res = await this.request('/minecraft/profile', { headers: { Authorization: `Bearer ${token}` } });
    const json = (await res.json()) as { id?: string; name?: string; skins?: { state?: string; url?: string; variant?: string }[] };
    const active = (json.skins ?? []).find((s) => s.state === 'ACTIVE') ?? null;
    return {
      id: String(json.id ?? ''), name: String(json.name ?? ''),
      skin: active?.url ? { url: active.url, variant: String(active.variant).toUpperCase() === 'SLIM' ? 'slim' : 'classic' } : null
    };
  }


  /** Cambia la skin activa de la cuenta (multipart: variant + file). */
  async uploadSkin(token: string, png: Buffer, variant: Variant): Promise<void> {
    const form = new FormData();
    form.append('variant', variant);
    form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'skin.png');
    await this.request('/minecraft/profile/skins', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  }

  /** Descarga una textura. Solo se aceptan direcciones https de minecraft.net (la URL viene de un servidor externo). */
  async downloadTexture(url: string): Promise<Buffer> {
    const u = new URL(url);
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !this.textureHost.test(u.hostname))
      throw new SkinError('Dirección de skin no permitida.');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(u, { signal: ctl.signal });
      if (!res.ok) throw new SkinApiError(res.status, `HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_SKIN_BYTES) throw new SkinError('La skin descargada es demasiado grande.');
      return buf;
    } finally { clearTimeout(timer); }
  }
}

export function friendlySkinError(e: unknown): string {
  if (e instanceof SkinError) return e.message;
  if (e instanceof SkinApiError) {
    if (e.status === 401) return 'Tu sesión de Minecraft venció. Cierra sesión y vuelve a entrar.';
    if (e.status === 403) return 'Mojang rechazó el cambio (la cuenta no tiene permiso para cambiar de skin).';
    if (e.status === 429) return 'Mojang pide esperar unos segundos antes de volver a cambiar la skin.';
    if (e.status === 400) return 'Mojang no aceptó la imagen. Debe ser un PNG de 64×64 píxeles.';
    if (e.status >= 500) return 'Los servidores de Mojang no responden ahora. Inténtalo en unos minutos.';
    return `Mojang respondió con un error (${e.status}).`;
  }
  return friendlyError(e, 'No se pudo completar la operación con la skin.');
}

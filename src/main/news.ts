// Noticias del launcher: un JSON que tú editas en GitHub (sin publicar una versión nueva) y que el
// launcher descarga al abrir. Las imágenes se descargan aparte y se guardan como datos locales, para
// que las noticias se vean también sin internet una vez leídas la primera vez.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface NewsImage { dataUrl: string }
export interface NewsItem { id: string; date: string; title: string; body: string; images: NewsImage[]; videoId: string | null }
export interface NewsResult { items: NewsItem[]; error: string | null; fromCache: boolean }

const MAX_ITEMS = 20;
const MAX_IMAGES_PER_ITEM = 4;
const MAX_IMAGE_BYTES = 6_000_000;
const MAX_TEXT = 4000;
const MAGIC: [Buffer, string][] = [
  [Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'],
  [Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg'],
  [Buffer.from([0x47, 0x49, 0x46, 0x38]), 'image/gif'],
  [Buffer.from('RIFF', 'ascii'), 'image/webp']
];

function sniffImage(buf: Buffer): string | null {
  for (const [magic, mime] of MAGIC) if (buf.subarray(0, magic.length).equals(magic)) return mime;
  return null;
}

function cleanText(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '';
}

// Acepta un enlace de YouTube en cualquier formato habitual, o el identificador de 11 caracteres
// directamente. Si no coincide con nada conocido, se descarta (nunca se usa el texto tal cual).
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
export function extractYouTubeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim();
  if (!v) return null;
  if (YOUTUBE_ID_RE.test(v)) return v;
  const m = v.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** Valida y recorta la forma del JSON. Un ítem con datos inválidos se descarta, no rompe los demás. */
function parseRaw(json: unknown): { id: string; date: string; title: string; body: string; images: string[]; video: string }[] {
  const arr = Array.isArray(json) ? json : Array.isArray((json as { items?: unknown })?.items) ? (json as { items: unknown[] }).items : [];
  const out: { id: string; date: string; title: string; body: string; images: string[]; video: string }[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const title = cleanText(r.title, 120);
    const body = cleanText(r.body, MAX_TEXT);
    if (!title && !body) continue; // una noticia vacía no aporta nada
    const images = Array.isArray(r.images) ? r.images.filter((u): u is string => typeof u === 'string').slice(0, MAX_IMAGES_PER_ITEM) : [];
    out.push({
      id: cleanText(r.id, 80) || `${cleanText(r.date, 10)}-${title}`,
      date: cleanText(r.date, 10),
      title: title || 'Aviso',
      body,
      images,
      video: typeof r.video === 'string' ? r.video : ''
    });
  }
  return out.slice(0, MAX_ITEMS);
}

async function downloadImage(url: string, timeoutMs: number, allowInsecure: boolean): Promise<NewsImage | null> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== 'https:' && !(allowInsecure && parsed.protocol === 'http:')) return null; // tú controlas el JSON, pero igual exigimos https
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(parsed, { signal: ctl.signal });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) return null;
    const mime = sniffImage(buf);
    if (!mime) return null; // no es una imagen conocida: se ignora, no rompe la noticia
    return { dataUrl: `data:${mime};base64,${buf.toString('base64')}` };
  } catch { return null; }
  finally { clearTimeout(timer); }
}

/** Descarga y arma las noticias. Si falla la red, devuelve lo último guardado en caché (si existe). */
export async function fetchNews(url: string, cacheFile: string, opts: { timeoutMs?: number; allowInsecureImages?: boolean } = {}): Promise<NewsResult> {
  const { timeoutMs = 12_000, allowInsecureImages = false } = opts;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let json: unknown;
    try {
      const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } finally { clearTimeout(timer); }

    const raw = parseRaw(json);
    const items: NewsItem[] = [];
    for (const r of raw) {
      const images: NewsImage[] = [];
      for (const u of r.images) {
        const img = await downloadImage(u, timeoutMs, allowInsecureImages);
        if (img) images.push(img);
      }
      items.push({ id: r.id, date: r.date, title: r.title, body: r.body, images, videoId: extractYouTubeId(r.video) });
    }
    items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)); // más reciente primero

    await mkdir(dirname(cacheFile), { recursive: true });
    await writeFile(cacheFile, JSON.stringify(items), 'utf-8');
    return { items, error: null, fromCache: false };
  } catch (error) {
    try {
      const cached = JSON.parse(await readFile(cacheFile, 'utf-8')) as NewsItem[];
      return { items: Array.isArray(cached) ? cached : [], error: null, fromCache: true };
    } catch {
      return { items: [], error: error instanceof Error ? error.message : 'No se pudieron cargar las noticias.', fromCache: false };
    }
  }
}

// Mensajes de error claros para el jugador (en español) y comprobaciones previas al lanzamiento.
import { statfs } from 'node:fs/promises';

const MSG_NETWORK = 'No se pudo conectar a internet o la conexión se interrumpió. Revisa tu red e inténtalo de nuevo.';
const MSG_DISK = 'No hay espacio suficiente en el disco. Libera espacio e inténtalo otra vez.';
const MSG_LOCKED = 'Windows bloqueó un archivo (antivirus o permisos). Cierra otras copias de Minecraft, agrega la carpeta .AntraxCraft como exclusión de tu antivirus e inténtalo de nuevo.';

const NETWORK = /\b(ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|EPIPE)\b|fetch failed|getaddrinfo|socket hang up|network (error|is unreachable)|timed? ?out/i;
const DISK = /\bENOSPC\b|no space left|not enough space/i;
const LOCKED = /\b(EPERM|EACCES|EBUSY)\b|access is denied|being used by another process/i;

function describe(e: unknown, depth = 0): string {
  if (depth > 3) return '';
  if (typeof e === 'string') return e;
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    const cause = (e as { cause?: unknown }).cause;
    return `${code ? String(code) : ''} ${e.message} ${cause ? describe(cause, depth + 1) : ''}`;
  }
  if (e && typeof e === 'object') {
    const o = e as { code?: unknown; message?: unknown };
    return `${o.code ? String(o.code) : ''} ${o.message ? String(o.message) : ''}`;
  }
  return '';
}

export function friendlyError(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  const text = describe(error);
  if (DISK.test(text)) return MSG_DISK;
  if (NETWORK.test(text)) return MSG_NETWORK;
  if (LOCKED.test(text)) return MSG_LOCKED;
  const detail = text.replace(/\s+/g, ' ').trim().slice(0, 160);
  return detail ? `${fallback} Detalle: ${detail}` : fallback;
}

// Los textos exactos que devuelve el inicio de sesión de Microsoft se confirmarán con pruebas reales;
// si ninguno coincide, se muestra el detalle original.
export function friendlyLoginError(error: unknown): string {
  const text = describe(error);
  if (/2148916233/.test(text)) return 'Esta cuenta Microsoft no tiene perfil de Xbox. Crea uno en xbox.com e inténtalo de nuevo.';
  if (/2148916238/.test(text)) return 'Es una cuenta de menor de edad: un adulto debe agregarla a un grupo familiar de Microsoft.';
  if (/2148916235/.test(text)) return 'Xbox Live no está disponible en tu país o región.';
  if (/does ?n.?t own|not own|game_?ownership|entitle|no (valid )?(minecraft|java)|profile.*not.*found|NOT_FOUND/i.test(text))
    return 'Esta cuenta no tiene Minecraft Java Edition. Compra el juego en minecraft.net con esa misma cuenta Microsoft.';
  if (NETWORK.test(text)) return MSG_NETWORK;
  if (/cancel|window (was )?closed|user (closed|aborted|denied)/i.test(text)) return 'Inicio de sesión cancelado.';
  return friendlyError(error, 'No se pudo completar el inicio de sesión.');
}

// Interpreta el registro del juego cuando se cierra con error. Devuelve null si no reconoce el problema.
export function explainGameLog(lines: string[]): string | null {
  const text = lines.join('\n');
  if (/OutOfMemoryError|Java heap space|GC overhead/i.test(text))
    return 'Minecraft se quedó sin memoria. Sube la RAM en Ajustes.';
  if (/Could not reserve enough space|Invalid maximum heap size|Could not create the Java Virtual Machine/i.test(text))
    return 'Windows no pudo reservar tanta memoria. Baja la RAM en Ajustes.';
  if (/present multiple times|duplicate mod|ResolutionException/i.test(text))
    return 'Hay mods duplicados en la carpeta mods. Deja solo AutoModpack en .AntraxCraft\\mods y vuelve a intentarlo.';
  if (/UnsupportedClassVersionError|class file version/i.test(text))
    return 'Problema con la versión de Java. Cierra y abre el launcher para que revise Java 21.';
  if (LOCKED.test(text)) return MSG_LOCKED;
  return null;
}

export async function freeSpaceGb(path: string): Promise<number | null> {
  try { const s = await statfs(path); return (Number(s.bavail) * Number(s.bsize)) / 2 ** 30; }
  catch { return null; } // si no se puede medir, no se bloquea el juego
}

// Basta con que el servidor responda (cualquier código HTTP): solo medimos si hay salida a internet.
export async function isOnline(url: string, timeoutMs = 6000): Promise<boolean> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try { await fetch(url, { method: 'HEAD', signal: ctl.signal }); return true; }
  catch { return false; }
  finally { clearTimeout(timer); }
}

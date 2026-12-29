// Detector de fallos: cuando Minecraft se cierra con error, busca la causa más común en el registro del juego,
// el reporte de crash y el log de la JVM, y devuelve un mensaje claro con la acción que el jugador puede tomar.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export type DiagnosisAction = 'repair' | 'settings' | 'report';
export interface Diagnosis { id: string; message: string; action: DiagnosisAction | null }

// Orden = prioridad: la primera regla que coincide gana.
const RULES: (Diagnosis & { test: RegExp })[] = [
  { id: 'automodpack-restart', test: /Successfully updated the modpack|Restart your game/i, action: null,
    message: 'AutoModpack terminó de actualizar los mods. Pulsa JUGAR de nuevo para entrar con todo al día.' },
  { id: 'out-of-memory', test: /OutOfMemoryError|Java heap space|GC overhead limit/i, action: 'settings',
    message: 'Minecraft se quedó sin memoria. Sube la RAM en Ajustes.' },
  { id: 'jvm-memory', test: /Could not reserve enough space|Invalid maximum heap size|Could not create the Java Virtual Machine/i, action: 'settings',
    message: 'Windows no pudo reservar tanta memoria. Baja la RAM en Ajustes.' },
  { id: 'duplicate-mods', test: /DuplicateModsFoundException|present multiple times|Duplicate mod|ResolutionException/i, action: 'repair',
    message: 'Hay mods repetidos en la carpeta mods. Pulsa Reparar para dejar una sola copia.' },
  { id: 'java-version', test: /UnsupportedClassVersionError|compiled by a more recent version of the Java Runtime/i, action: 'report',
    message: 'La versión de Java no es compatible. Cierra y abre el launcher para que revise Java 21; si sigue igual, copia el informe.' },
  { id: 'mod-load', test: /Missing or unsupported mandatory dependencies|ModLoadingException/i, action: 'report',
    message: 'Un mod no pudo cargarse (falta otro mod o es incompatible). Abre el juego una vez más para que AutoModpack termine de descargar; si sigue igual, copia el informe.' },
  { id: 'mod-conflict', test: /Mixin apply failed|MixinApplyError|InvalidMixinException/i, action: 'repair',
    message: 'Dos mods chocan entre sí. Pulsa Reparar; si sigue igual, copia el informe.' },
  { id: 'graphics-driver', test: /Pixel format not accelerated|GLFW error 6554[23]|Problematic frame:[\s\S]{0,150}?\b(ig[0-9a-z]*icd\d*|nvoglv\d*|atio6axx|atioglxx)\.dll/i, action: 'report',
    message: 'Falló el controlador de la tarjeta gráfica. Actualiza los drivers de tu GPU (NVIDIA, AMD o Intel) e inténtalo de nuevo.' },
  { id: 'disk-full', test: /No space left on device|not enough space on the disk/i, action: null,
    message: 'No hay espacio en el disco. Libera espacio e inténtalo otra vez.' },
  { id: 'file-locked', test: /AccessDeniedException|Access is denied|being used by another process/i, action: 'report',
    message: 'Windows bloqueó un archivo del juego (antivirus o permisos). Agrega la carpeta .AntraxCraft como exclusión de tu antivirus e inténtalo de nuevo.' }
];

export function diagnose(text: string): Diagnosis | null {
  for (const { test, ...d } of RULES) if (test.test(text)) return d;
  return null;
}

async function newestSince(dir: string, name: RegExp, sinceMs: number): Promise<string | null> {
  let best: { path: string; t: number } | null = null;
  for (const f of (await readdir(dir).catch(() => [] as string[])).filter((n) => name.test(n))) {
    const path = join(dir, f);
    const t = (await stat(path).catch(() => null))?.mtimeMs ?? 0;
    if (t >= sinceMs && (!best || t > best.t)) best = { path, t };
  }
  return best?.path ?? null;
}
const head = (t: string, n: number) => t.split(/\r?\n/).slice(0, n).join('\n');
const tail = (t: string, n: number) => t.split(/\r?\n/).slice(-n).join('\n');

/** Texto de apoyo de ESTE intento (solo archivos modificados desde que se lanzó el juego). Solo se analiza; no se muestra ni se guarda. */
export async function readEvidence(root: string, launchedAtMs: number): Promise<string> {
  const since = launchedAtMs - 5000;
  const parts: string[] = [];
  const crash = await newestSince(join(root, 'crash-reports'), /^crash-.*\.txt$/i, since);
  if (crash) parts.push(head(await readFile(crash, 'utf-8').catch(() => ''), 150));
  const hs = await newestSince(root, /^hs_err_pid\d+\.log$/i, since);
  if (hs) parts.push(head(await readFile(hs, 'utf-8').catch(() => ''), 80));
  const log = join(root, 'logs', 'latest.log');
  if (((await stat(log).catch(() => null))?.mtimeMs ?? 0) >= since) parts.push(tail(await readFile(log, 'utf-8').catch(() => ''), 300));
  return parts.join('\n');
}

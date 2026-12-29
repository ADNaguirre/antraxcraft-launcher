// Modo de pantalla: pantalla completa 1080p o ventana.
import { readFile, writeFile } from 'node:fs/promises';
import type { WindowMode } from './ram';

export const windowFor = (mode: WindowMode) =>
  mode === 'windowed'
    ? { width: 1280, height: 720, fullscreen: false }
    : { width: 1920, height: 1080, fullscreen: true };

// Minecraft recuerda "fullscreen" en options.txt y lo respeta aunque no se le pida pantalla completa,
// así que antes de jugar se ajusta SOLO esa línea. El resto del archivo no se toca.
export async function applyFullscreenOption(optionsFile: string, mode: WindowMode): Promise<void> {
  let text: string;
  try { text = await readFile(optionsFile, 'utf-8'); } catch { return; } // aún no existe: Minecraft lo crea
  const next = text.replace(/^fullscreen:(true|false)(?=\r?$)/m, `fullscreen:${mode === 'fullscreen'}`);
  if (next !== text) await writeFile(optionsFile, next, 'utf-8');
}

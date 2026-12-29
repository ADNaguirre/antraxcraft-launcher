// Opciones de memoria RAM según el equipo del jugador (sin dependencias de Electron).
import { totalmem } from 'node:os';
import { readFile, writeFile } from 'node:fs/promises';

export type WindowMode = 'fullscreen' | 'windowed';
export type PerfProfile = 'normal' | 'modest';
export interface Settings { ramGb: number; windowMode: WindowMode; performance: PerfProfile; presence: boolean }

export const totalRamGb = () => Math.round(totalmem() / 2 ** 30);

// Nunca se ofrece más del 75 % de la RAM del equipo, para que Windows siga funcionando.
export function ramOptions(total = totalRamGb()): number[] {
  const cap = Math.max(2, Math.floor(total * 0.75));
  return [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32].filter((g) => g <= cap);
}

// El servidor usa muchos mods (~170), así que se recomienda más que el mínimo.
export function recommendedRamGb(total = totalRamGb()): number {
  const pick = total >= 24 ? 8 : total >= 16 ? 6 : total >= 12 ? 5 : total >= 8 ? 4 : 3;
  const opts = ramOptions(total);
  return opts.includes(pick) ? pick : opts[opts.length - 1];
}

export async function loadSettings(file: string): Promise<Settings> {
  const defaults: Settings = { ramGb: recommendedRamGb(), windowMode: 'fullscreen', performance: 'normal', presence: true };
  try {
    const raw = JSON.parse(await readFile(file, 'utf-8'));
    const g = Number(raw?.ramGb);
    return {
      ramGb: ramOptions().includes(g) ? g : defaults.ramGb,
      windowMode: raw?.windowMode === 'windowed' ? 'windowed' : 'fullscreen',
      performance: raw?.performance === 'modest' ? 'modest' : 'normal',
      presence: raw?.presence !== false
    };
  } catch { return defaults; } // sin archivo o dañado: valores recomendados
}

// Guarda solo lo que se envía y valida cada valor; lo inválido se ignora.
export async function saveSettings(file: string, patch: Partial<Settings>): Promise<Settings> {
  const current = await loadSettings(file);
  const next: Settings = {
    ramGb: typeof patch.ramGb === 'number' && ramOptions().includes(patch.ramGb) ? patch.ramGb : current.ramGb,
    windowMode: patch.windowMode === 'windowed' || patch.windowMode === 'fullscreen' ? patch.windowMode : current.windowMode,
    performance: patch.performance === 'modest' || patch.performance === 'normal' ? patch.performance : current.performance,
    presence: typeof patch.presence === 'boolean' ? patch.presence : current.presence
  };
  await writeFile(file, JSON.stringify(next), 'utf-8');
  return next;
}

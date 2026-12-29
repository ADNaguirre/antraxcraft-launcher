// Perfil de rendimiento "PC modesta": baja SOLO algunos ajustes de vídeo de options.txt para ganar FPS.
// Reglas de seguridad: nunca sube un ajuste (solo baja los que están más pesados), solo toca líneas que ya existen
// y cuyo valor tiene el formato esperado, guarda los valores originales y los restaura al volver a "Normal".
import { readFile, writeFile } from 'node:fs/promises';
import type { PerfProfile } from './ram';

type Kind = 'int' | 'float' | 'bool';
interface Rule { kind: Kind; value: string; lighter: 'lower' | 'higher' }

const MODEST: Record<string, Rule> = {
  renderDistance:        { kind: 'int',   value: '6',     lighter: 'lower' },
  simulationDistance:    { kind: 'int',   value: '5',     lighter: 'lower' },
  graphicsMode:          { kind: 'int',   value: '0',     lighter: 'lower' },  // 0 = rápido
  particles:             { kind: 'int',   value: '1',     lighter: 'higher' }, // 1 = reducidas, 2 = mínimas
  entityShadows:         { kind: 'bool',  value: 'false', lighter: 'lower' },
  biomeBlendRadius:      { kind: 'int',   value: '1',     lighter: 'lower' },
  entityDistanceScaling: { kind: 'float', value: '0.75',  lighter: 'lower' },
  maxFps:                { kind: 'int',   value: '60',    lighter: 'lower' },
  mipmapLevels:          { kind: 'int',   value: '2',     lighter: 'lower' }
};

const VALID: Record<Kind, RegExp> = { int: /^-?\d+$/, float: /^-?\d+(\.\d+)?$/, bool: /^(true|false)$/ };
const num = (v: string) => (v === 'true' ? 1 : v === 'false' ? 0 : Number(v));
const lineRe = (key: string) => new RegExp(`^${key}:([^\\r\\n]*)`, 'm');
const heavier = (current: string, rule: Rule) =>
  rule.lighter === 'lower' ? num(current) > num(rule.value) : num(current) < num(rule.value);

interface State { applied: PerfProfile; original: Record<string, string> }
async function readState(file: string): Promise<State> {
  try {
    const s = JSON.parse(await readFile(file, 'utf-8'));
    return { applied: s?.applied === 'modest' ? 'modest' : 'normal', original: s?.original && typeof s.original === 'object' ? s.original : {} };
  } catch { return { applied: 'normal', original: {} }; }
}

/** Aplica el perfil elegido antes de jugar. Devuelve cuántos ajustes cambió. */
export async function applyPerformance(optionsFile: string, stateFile: string, profile: PerfProfile): Promise<{ changed: number }> {
  const state = await readState(stateFile);
  const text = await readFile(optionsFile, 'utf-8').catch(() => null);

  if (profile === 'modest') {
    // Ya aplicado: no se vuelve a tocar, para respetar lo que el jugador cambie dentro del juego.
    // Sin options.txt (primer arranque): se aplica en el siguiente.
    if (state.applied === 'modest' || text === null) return { changed: 0 };
    const original: Record<string, string> = {};
    let next = text, seen = 0;
    for (const [key, rule] of Object.entries(MODEST)) {
      const m = lineRe(key).exec(next);
      if (!m || !VALID[rule.kind].test(m[1])) continue;
      seen++;
      if (heavier(m[1], rule)) { original[key] = m[1]; next = next.replace(lineRe(key), () => `${key}:${rule.value}`); }
    }
    if (seen === 0) return { changed: 0 }; // archivo aún incompleto: se reintenta en el próximo arranque
    if (next !== text) await writeFile(optionsFile, next, 'utf-8');
    await writeFile(stateFile, JSON.stringify({ applied: 'modest', original }), 'utf-8');
    return { changed: Object.keys(original).length };
  }

  // Normal: solo se restauran los ajustes que siguen con el valor del perfil (si el jugador los cambió, se respetan).
  if (state.applied !== 'modest') return { changed: 0 };
  let changed = 0;
  if (text !== null) {
    let next = text;
    for (const [key, orig] of Object.entries(state.original)) {
      const rule = MODEST[key];
      if (!rule || !VALID[rule.kind].test(orig)) continue;
      const m = lineRe(key).exec(next);
      if (m && m[1] === rule.value) { next = next.replace(lineRe(key), () => `${key}:${orig}`); changed++; }
    }
    if (next !== text) await writeFile(optionsFile, next, 'utf-8');
  }
  await writeFile(stateFile, JSON.stringify({ applied: 'normal', original: {} }), 'utf-8');
  return { changed };
}

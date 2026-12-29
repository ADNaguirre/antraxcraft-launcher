// Reparación de la instancia del juego. Nunca borra nada del jugador: lo que quita lo mueve a
// <instancia>\.antrax-backup\mods. No toca mundos, capturas, options.txt ni servers.dat.
import { readdir, mkdir, rename, rm, copyFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

// Identifica un mod por su nombre sin versión:
//   "fancymenu_neoforge_3.8.1_MC_1.21.1.jar"                  -> "fancymenu"
//   "DungeonsAriseSevenSeas-1.21.x-1.0.3.2-neoforge.jar"      -> "dungeonsarisesevenseas"
// El último corte (guion + número con punto, como "-1.21.x") es lo bastante estricto para no recortar
// nombres como "mod-3d-skin"; así una versión nueva del mismo mod se reconoce como el mismo mod.
export const modKey = (file: string) =>
  file.toLowerCase().split(/[_-]neoforge/)[0].split(/[_-]mc[_\d]/)[0].split(/[_-]\d+\.[\dx]/)[0];

// Las versiones 0.3.0 y 0.3.1 del launcher copiaban estos tres mods; ahora los entrega AutoModpack.
// Solo se borran archivos con EXACTAMENTE el nombre que puso el launcher.
const LEGACY_LAUNCHER_MODS = [
  'fancymenu_neoforge_3.8.1_MC_1.21.1.jar',
  'konkrete_neoforge_1.9.9_MC_1.21.jar',
  'melody_neoforge_1.0.10_MC_1.21.jar'
];

export async function cleanupLegacyFiles(root: string): Promise<number> {
  let removed = 0;
  for (const file of LEGACY_LAUNCHER_MODS) {
    const path = join(root, 'mods', file);
    if (await stat(path).then(() => true, () => false)) { await rm(path, { force: true }); removed++; }
  }
  await rm(join(root, '.antrax-config-version'), { force: true });
  return removed;
}

const listJars = async (dir: string) =>
  (await readdir(dir).catch(() => [] as string[])).filter((f) => f.toLowerCase().endsWith('.jar'));

async function jarsUnder(dir: string): Promise<string[]> {
  try { return (await readdir(dir, { recursive: true })).map((f) => basename(String(f))).filter((f) => f.toLowerCase().endsWith('.jar')); }
  catch { return []; }
}

async function moveToBackup(root: string, file: string) {
  const dst = join(root, '.antrax-backup', 'mods');
  await mkdir(dst, { recursive: true });
  await rm(join(dst, file), { force: true });
  await rename(join(root, 'mods', file), join(dst, file));
}

/** Devuelve la lista de acciones realizadas (vacía si no había nada que reparar). */
export async function repairInstance(root: string, bundledModsDir: string): Promise<string[]> {
  const actions: string[] = [];
  const mods = join(root, 'mods');
  await mkdir(mods, { recursive: true });

  const legacy = await cleanupLegacyFiles(root);
  if (legacy > 0) actions.push(`Se quitaron ${legacy} mod(s) antiguo(s) que instalaba el launcher.`);

  // 1) Copias repetidas de AutoModpack: se conserva la más reciente.
  const copies = (await listJars(mods)).filter((f) => modKey(f) === 'automodpack');
  if (copies.length > 1) {
    const dated = await Promise.all(copies.map(async (f) => ({ f, t: (await stat(join(mods, f))).mtimeMs })));
    dated.sort((a, b) => b.t - a.t);
    for (const { f } of dated.slice(1)) await moveToBackup(root, f);
    actions.push(`Se quitó ${copies.length - 1} copia(s) repetida(s) de AutoModpack.`);
  }

  // 2) Si falta AutoModpack, se reinstala desde el launcher.
  if (!(await listJars(mods)).some((f) => modKey(f) === 'automodpack')) {
    const bundled = (await listJars(bundledModsDir)).find((f) => modKey(f) === 'automodpack');
    if (bundled) { await copyFile(join(bundledModsDir, bundled), join(mods, bundled)); actions.push('Se reinstaló AutoModpack.'); }
  }

  // 3) Mods de la carpeta mods que AutoModpack ya entrega por su cuenta: provocan "mods duplicados".
  const packKeys = new Set((await jarsUnder(join(root, 'automodpack'))).map(modKey));
  packKeys.delete('automodpack');
  const repeated = (await listJars(mods)).filter((f) => { const k = modKey(f); return k !== 'automodpack' && packKeys.has(k); });
  for (const f of repeated) await moveToBackup(root, f);
  if (repeated.length) actions.push(`Se movieron ${repeated.length} mod(s) repetido(s) a .antrax-backup\\mods: ${repeated.join(', ')}.`);

  return actions;
}

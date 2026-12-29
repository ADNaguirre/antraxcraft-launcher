// Limpieza del instalador que electron-updater deja descargado en %LOCALAPPDATA%\<app>-updater.
// Se usa cuando el launcher ya está en la última versión: en ese momento esos instaladores no sirven para nada.
import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

// Solo se borran archivos del actualizador (instaladores, temporales y su archivo de información).
const REMOVABLE = /\.(exe|blockmap)$/i;

/** Borra los instaladores descargados. Devuelve los bytes liberados. Un archivo bloqueado se omite sin error. */
export async function cleanupUpdaterCache(root: string): Promise<number> {
  let freed = 0;
  for (const dir of [root, join(root, 'pending')]) {
    for (const name of await readdir(dir).catch(() => [] as string[])) {
      if (!REMOVABLE.test(name) && name !== 'update-info.json') continue;
      const path = join(dir, name);
      const info = await stat(path).catch(() => null);
      if (!info?.isFile()) continue;
      try { await rm(path, { force: true }); freed += info.size; } catch { /* en uso (p. ej. el instalador aún termina): se limpia en otro arranque */ }
    }
  }
  return freed;
}

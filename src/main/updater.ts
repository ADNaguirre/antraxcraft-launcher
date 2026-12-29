// Actualización automática del launcher (electron-updater + GitHub Releases).
// En desarrollo no hace nada. Todo lo que ocurre se anota en %APPDATA%\antraxcraft-launcher\updater.log
import { app, BrowserWindow, ipcMain } from 'electron';
import { autoUpdater } from 'electron-updater';
import { appendFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanupUpdaterCache } from './updaterCache';

export type UpdateState = {
  state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'disabled';
  version?: string;
  percent?: number;
  detail?: string;
};

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000; // cada 4 horas mientras el launcher siga abierto

export function setupAutoUpdater(getWindow: () => BrowserWindow | null, isBusy: () => boolean) {
  const logFile = join(app.getPath('userData'), 'updater.log');
  try { if (statSync(logFile).size > 200_000) writeFileSync(logFile, ''); } catch { /* aún no existe */ }
  const log = (level: string, msg: unknown) => {
    const text = msg instanceof Error ? (msg.stack ?? msg.message) : typeof msg === 'string' ? msg : JSON.stringify(msg);
    try { appendFileSync(logFile, `${new Date().toISOString()} [${level}] ${text}\n`); } catch { /* el registro nunca debe romper el launcher */ }
  };

  let current: UpdateState = { state: app.isPackaged ? 'idle' : 'disabled' };
  const send = (s: UpdateState) => { current = s; getWindow()?.webContents.send('launcher:update', s); };
  const fail = (e: unknown) => {
    log('error', e as Error);
    send({ state: 'error', detail: String((e as Error)?.message ?? e).slice(0, 200) });
  };

  const check = async () => {
    if (current.state === 'downloading' || current.state === 'ready') return;
    send({ state: 'checking' });
    try { await autoUpdater.checkForUpdates(); } catch (e) { fail(e); }
  };

  ipcMain.handle('launcher:get-update', () => current);
  ipcMain.handle('launcher:check-update', async () => { if (app.isPackaged) void check(); return current; });
  ipcMain.handle('launcher:install-update', () => {
    if (current.state !== 'ready') return { ok: false, message: 'No hay ninguna actualización lista.' };
    if (isBusy()) return { ok: false, message: 'Cierra Minecraft antes de actualizar el launcher.' };
    log('info', 'Instalando actualización y reiniciando el launcher');
    autoUpdater.quitAndInstall(true, true); // instalación silenciosa y reabrir el launcher
    return { ok: true, message: '' };
  });

  if (!app.isPackaged) return;

  log('info', `Launcher v${app.getVersion()} iniciado; el actualizador está activo`);
  autoUpdater.logger = {
    info: (m: unknown) => log('info', m),
    warn: (m: unknown) => log('warn', m),
    error: (m: unknown) => log('error', m)
  };
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // si el jugador cierra el launcher, se instala solo

  autoUpdater.on('update-available', (info) => { log('info', `Versión nueva disponible: ${info.version}`); send({ state: 'downloading', version: info.version, percent: 0 }); });
  autoUpdater.on('download-progress', (p) => send({ ...current, state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => { log('info', `Descargada: ${info.version}`); send({ state: 'ready', version: info.version }); });
  autoUpdater.on('update-not-available', () => {
    log('info', 'Sin versiones nuevas');
    send({ state: 'uptodate' });
    // Ya estamos en la última versión: el instalador descargado sobra. Se espera unos segundos por si el
    // instalador de la actualización anterior aún está terminando, y se cancela si mientras tanto empezó otra descarga.
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      setTimeout(() => {
        if (current.state !== 'uptodate') return;
        void cleanupUpdaterCache(join(localAppData, `${app.getName()}-updater`))
          .then((bytes) => { if (bytes > 0) log('info', `Limpieza: instaladores antiguos eliminados (${(bytes / 1048576).toFixed(1)} MB)`); })
          .catch(() => undefined);
      }, 10_000);
    }
  });
  autoUpdater.on('error', fail);

  setTimeout(() => void check(), 3000);
  setInterval(() => void check(), CHECK_EVERY_MS);
}

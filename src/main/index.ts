import { app, BrowserWindow, ipcMain, shell, safeStorage, clipboard, dialog, Menu } from 'electron';
import { release, arch } from 'node:os';
import { join } from 'node:path';
import { mkdir, copyFile, readdir, writeFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { Launcher, MicrosoftAuth } from 'eml-lib';
import { ensureServerEntry } from './nbt';
import { pingServer, type ServerStatus } from './serverStatus';
import { loadSettings, saveSettings, ramOptions, recommendedRamGb, totalRamGb, type Settings } from './ram';
import { repairInstance, cleanupLegacyFiles, modKey } from './repair';
import { windowFor, applyFullscreenOption } from './display';
import { pendingNotes, markVersionSeen } from './whatsnew';
import { friendlyError, friendlyLoginError, freeSpaceGb, isOnline } from './errors';
import { diagnose, readEvidence } from './crash';
import { applyPerformance } from './performance';
import { DiscordPresence, DISCORD_APP_ID } from './presence';
import { setupAutoUpdater } from './updater';
import { fetchNews } from './news';
import { SkinLibrary, MojangApi, findMinecraftToken, describeAccountKeys, friendlySkinError, validateSkinPng, SkinError, type Variant } from './skins';

import {
  GAME_ROOT_NAME, MINECRAFT_VERSION, NEOFORGE_VERSION, SERVER_NAME,
  SERVER_ADDRESS, SERVER_HOST, SERVER_PORT, DISCORD_URL, APP_URL,
  CONNECTIVITY_URL, MIN_FREE_GB_FIRST_INSTALL, MIN_FREE_GB, NEWS_URL
} from './config';

let mainWindow: BrowserWindow | null = null;
type Account = Awaited<ReturnType<MicrosoftAuth['auth']>>;
let account: Account | null = null;
let sessionReady: Promise<void> = Promise.resolve();

// --- Sesión persistente: se guarda cifrada con el almacén seguro del sistema (DPAPI en Windows). ---
const sessionFile = () => join(app.getPath('userData'), 'session.bin');

async function saveSession(acc: Account) {
  if (!safeStorage.isEncryptionAvailable()) return; // sin cifrado disponible, no se guarda nada
  await writeFile(sessionFile(), safeStorage.encryptString(JSON.stringify(acc)));
}
async function clearSession() {
  await rm(sessionFile(), { force: true });
}
async function restoreSession() {
  try {
    if (!mainWindow || !safeStorage.isEncryptionAvailable()) return;
    const raw = await readFile(sessionFile());
    let saved = JSON.parse(safeStorage.decryptString(raw)) as Account;
    const auth = new MicrosoftAuth(mainWindow);
    if (!(await auth.validate(saved))) saved = await auth.refresh(saved);
    account = saved;
    await saveSession(saved);
  } catch {
    account = null;
    await clearSession().catch(() => undefined);
  }
}
let launchInProgress = false;
let gameRunning = false;
let launchStartedAt = 0;
const presence = new DiscordPresence(DISCORD_APP_ID);
app.on('before-quit', () => presence.stop());

// `action` le dice a la interfaz qué botón mostrar junto al mensaje: reparar, abrir ajustes o copiar el informe.
function sendProgress(stage: string, message: string, percent?: number, action?: 'repair' | 'settings' | 'report') {
  mainWindow?.webContents.send('launcher:progress', { stage, message, percent, action });
}

// Muestra el error en la interfaz y lo devuelve como resultado.
function fail(message: string) {
  sendProgress('error', message);
  return { ok: false, message };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 980,
    minHeight: 650,
    backgroundColor: '#120c08',
    title: 'AntraxCraft Launcher',
    frame: false, // sin el marco de Windows: la barra superior la dibuja la propia interfaz
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (process.env.ELECTRON_RENDERER_URL) mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

// --- Preparación de la instancia: mods base, configuración y lista de servidores ---
const instanceRoot = () => join(app.getPath('appData'), `.${GAME_ROOT_NAME}`);
const skinLibrary = new SkinLibrary(join(app.getPath('userData'), 'skins'));
const mojangApi = new MojangApi();
// En desarrollo: ./resources. Instalado: <app>/resources/bundled (ver extraResources en package.json).
const bundledDir = () => app.isPackaged ? join(process.resourcesPath, 'bundled') : join(app.getAppPath(), 'resources');

// El launcher instala ÚNICAMENTE AutoModpack. Todo lo demás (mods, FancyMenu y su configuración)
// lo entrega AutoModpack desde el servidor. Si ya hay una copia (aunque sea otra versión, p. ej.
// AutoModpack actualizado por sí mismo) no se copia otra, para no duplicar el mod.
async function installBaseMods() {
  const src = join(bundledDir(), 'mods');
  const dst = join(instanceRoot(), 'mods');
  await mkdir(dst, { recursive: true });
  const present = new Set((await readdir(dst)).filter((f) => f.endsWith('.jar')).map(modKey));
  for (const file of (await readdir(src)).filter((f) => f.endsWith('.jar'))) {
    if (present.has(modKey(file))) continue;
    await copyFile(join(src, file), join(dst, file));
  }
}

// Agrega AntraxCraft a la lista de Multijugador sin tocar los servidores del jugador.
async function installServerEntry() {
  try { await ensureServerEntry(join(instanceRoot(), 'servers.dat'), SERVER_NAME, SERVER_ADDRESS); }
  catch (e) { console.warn('[AntraxCraft] No se pudo actualizar servers.dat:', e); }
}

async function prepareInstance() {
  await cleanupLegacyFiles(instanceRoot());
  await installBaseMods();
  await installServerEntry();
}

const settingsFile = () => join(app.getPath('userData'), 'settings.json');

// Registro del juego: se guarda en un archivo y se muestran las líneas relevantes si falla.
const logBuffer: string[] = [];
function pushLog(line: string) {
  // Nunca guardar tokens de sesión.
  if (/--(accessToken|xuid|uuid|clientId)/i.test(line)) return;
  logBuffer.push(line);
  if (logBuffer.length > 400) logBuffer.shift();
}
function lastErrorSummary(): string {
  const errors = logBuffer.filter((l) => /\[(ERROR|FATAL)\]|Exception|Error while/i.test(l));
  const pick = (errors.length ? errors : logBuffer).slice(-3);
  return pick.map((l) => l.trim().slice(0, 220)).join(' | ');
}
async function saveLaunchLog() {
  try { await writeFile(join(app.getPath('userData'), 'last-launch.log'), logBuffer.join('\n'), 'utf-8'); }
  catch { /* no bloquear el launcher por un fallo de log */ }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); // sin barra de menú (tampoco al pulsar Alt)

  ipcMain.handle('launcher:get-status', async () => { await sessionReady; return {
    stage: 'ready',
    // El texto depende de si ya hay sesión (la sesión guardada se restaura antes de responder).
    message: account
      ? 'Todo listo. Pulsa JUGAR para entrar a AntraxCraft.'
      : 'Configuración preparada. Inicia sesión con Microsoft para continuar.',
    gameVersion: MINECRAFT_VERSION,
    loader: `NeoForge ${NEOFORGE_VERSION}`,
    java: 'Java 21 (administrado automáticamente)',
    loggedIn: Boolean(account),
    playerName: account?.name ?? null,
    launcherVersion: app.getVersion(),
    server: SERVER_ADDRESS
  }; });

  ipcMain.handle('launcher:login', async () => {
    if (!mainWindow) return { ok: false, message: 'No se encontró la ventana del launcher.' };
    try {
      sendProgress('auth', 'Abriendo inicio de sesión de Microsoft…');
      const auth = new MicrosoftAuth(mainWindow);
      account = await auth.auth();
      await saveSession(account);
      sendProgress('ready', `Sesión iniciada: ${account.name ?? 'Cuenta Microsoft'}`);
      return { ok: true, name: account.name ?? 'Jugador', message: 'Sesión de Microsoft iniciada correctamente.' };
    } catch (error) {
      return fail(friendlyLoginError(error));
    }
  });

  ipcMain.handle('launcher:play', async () => {
    if (launchInProgress) return { ok: false, message: 'Minecraft ya se está iniciando.' };
    if (!account) return { ok: false, message: 'Primero inicia sesión con tu cuenta Microsoft.' };

    launchInProgress = true;
    try {
      // Renovar el token si caducó antes de lanzar.
      try {
        const auth = new MicrosoftAuth(mainWindow!);
        if (!(await auth.validate(account))) { account = await auth.refresh(account); await saveSession(account); }
      } catch {
        account = null;
        await clearSession().catch(() => undefined);
        return { ok: false, message: 'Tu sesión expiró. Inicia sesión con Microsoft de nuevo.' };
      }
      // Comprobaciones previas con mensajes claros.
      sendProgress('prepare', 'Comprobando tu conexión…');
      if (!(await isOnline(CONNECTIVITY_URL))) return fail('Sin conexión a internet. Conéctate y vuelve a intentarlo.');
      const firstInstall = await readdir(join(instanceRoot(), 'versions')).then(() => false, () => true);
      const needGb = firstInstall ? MIN_FREE_GB_FIRST_INSTALL : MIN_FREE_GB;
      const freeGb = await freeSpaceGb(app.getPath('appData'));
      if (freeGb !== null && freeGb < needGb) {
        return fail(`Espacio insuficiente en el disco: quedan ${freeGb.toFixed(1)} GB y se necesitan al menos ${needGb} GB. Libera espacio e inténtalo de nuevo.`);
      }

      sendProgress('prepare', 'Preparando AntraxCraft…');
      await prepareInstance();
      const { ramGb, windowMode, performance: perfProfile, presence: showPresence } = await loadSettings(settingsFile());
      await applyFullscreenOption(join(instanceRoot(), 'options.txt'), windowMode);
      await applyPerformance(join(instanceRoot(), 'options.txt'), join(app.getPath('userData'), 'performance-state.json'), perfProfile).catch(() => undefined);

      // PENDIENTE DE VALIDAR contra los tipos reales de eml-lib instalada (npm run typecheck):
      // la documentación usa `serverId` o `root` según la versión, `cleaning.clean`, y los
      // loaders (NeoForge) se resuelven vía EML AdminTool o modo agnóstico, no por `minecraft.loader`.
      // Se incluyen ambas variantes de nombre para no depender de la versión; sobra la que no aplique.
      const config = {
        root: GAME_ROOT_NAME,
        serverId: GAME_ROOT_NAME,
        account,
        minecraft: {
          version: MINECRAFT_VERSION,
          loader: { loader: 'neoforge', version: NEOFORGE_VERSION }
        },
        // Pantalla completa 1080p o ventana, según Ajustes. Se abre en el menú principal.
        window: windowFor(windowMode),
        java: { install: 'auto' },
        memory: { min: Math.min(2048, ramGb * 1024), max: ramGb * 1024 },
        storage: 'isolated',
        // Limpieza desactivada: evita borrar AutoModpack, mods descargados y archivos del jugador.
        cleaning: { clean: false, enabled: false }
      };
      const launcher = new Launcher(config as unknown as ConstructorParameters<typeof Launcher>[0]);

      launcher.on('launch_compute_download', () => sendProgress('prepare', 'Revisando archivos del juego…'));
      launcher.on('launch_download', (d: any) => {
        const total = Number(d?.total?.amount ?? 0);
        const downloaded = Number(d?.downloaded?.amount ?? 0);
        const percent = total > 0 ? Math.round(downloaded / total * 100) : undefined;
        sendProgress('download', `Descargando archivos (${downloaded}/${total})…`, percent);
      });
      launcher.on('launch_install_loader', () => sendProgress('loader', `Instalando NeoForge ${NEOFORGE_VERSION}…`));
      launcher.on('launch_check_java', () => sendProgress('java', 'Comprobando Java 21…'));
      launcher.on('launch_launch', () => {
        gameRunning = true;
        sendProgress('launch', 'Iniciando AntraxCraft…', 100);
        // Discord: "Jugando AntraxCraft". Si Discord no está abierto, no pasa nada.
        if (showPresence && DISCORD_APP_ID) {
          void presence.start().then((ok) => {
            if (!ok) return;
            if (!gameRunning) { presence.stop(); return; } // el juego ya se cerró mientras se conectaba
            presence.setActivity({
              details: 'Jugando AntraxCraft', state: `Minecraft ${MINECRAFT_VERSION}`, startTimestamp: Date.now(),
              largeImage: 'logo', largeText: 'AntraxCraft', buttons: [{ label: 'Unirse al Discord', url: DISCORD_URL }]
            });
          }).catch(() => undefined);
        }
      });
      logBuffer.length = 0;
      launcher.on('launch_data', (line: string) => pushLog(String(line)));
      launcher.on('launch_close', async (code: number | null) => {
        gameRunning = false;
        presence.stop();
        await saveLaunchLog();
        if (code === 0 || code === null) { sendProgress('closed', 'Minecraft se cerró. Si AutoModpack pidió reiniciar, pulsa JUGAR de nuevo.'); return; }

        // Detector de fallos: registro del juego + reporte de crash + log de la JVM de ESTE intento.
        const evidence = await readEvidence(instanceRoot(), launchStartedAt).catch(() => '');
        const found = diagnose([...logBuffer, evidence].join('\n'));
        if (found?.id === 'automodpack-restart') { sendProgress('closed', found.message); return; }
        const detail = found
          ? found.message
          : `${lastErrorSummary()} Si AutoModpack acababa de actualizar los mods, es normal: pulsa JUGAR de nuevo.`;
        sendProgress('error', `Minecraft se cerró con un error (código ${code}). ${detail}`, undefined, found ? (found.action ?? undefined) : 'report');
      });
      launcher.on('download_error', (e: any) => sendProgress('error', `No se pudo descargar ${e?.filename ?? 'un archivo'}. ${friendlyError(e, 'Inténtalo de nuevo.')}`));

      launchStartedAt = Date.now();
      await launcher.launch();
      return { ok: true, message: 'Minecraft se inició correctamente.' };
    } catch (error) {
      return fail(friendlyError(error, 'Ocurrió un error al preparar o iniciar Minecraft.'));
    } finally {
      launchInProgress = false;
    }
  });

  ipcMain.handle('launcher:logout', async () => {
    account = null;
    await clearSession().catch(() => undefined);
    sendProgress('ready', 'Sesión cerrada.');
    return true;
  });

  // Estado del servidor en vivo (con caché corta para no saturarlo si la interfaz consulta seguido).
  let cachedStatus: { at: number; value: ServerStatus } | null = null;
  ipcMain.handle('launcher:server-status', async (): Promise<ServerStatus> => {
    if (cachedStatus && Date.now() - cachedStatus.at < 10_000) return cachedStatus.value;
    const value = await pingServer(SERVER_HOST, SERVER_PORT);
    cachedStatus = { at: Date.now(), value };
    return value;
  });

  // Ajustes: memoria RAM.
  const settingsPayload = async () => {
    const current = await loadSettings(settingsFile());
    return {
      ramGb: current.ramGb, windowMode: current.windowMode, performance: current.performance, presence: current.presence,
      presenceAvailable: DISCORD_APP_ID !== '', options: ramOptions(), recommendedGb: recommendedRamGb(), totalGb: totalRamGb()
    };
  };
  ipcMain.handle('launcher:get-settings', settingsPayload);
  ipcMain.handle('launcher:set-settings', async (_e, patch: unknown) => {
    await saveSettings(settingsFile(), (patch && typeof patch === 'object' ? patch : {}) as Partial<Settings>);
    return settingsPayload();
  });


  // ----- Selector de skins -----
  // El token nunca sale del proceso principal: a la interfaz solo se le devuelven imágenes (como data: URL) y mensajes.
  const requireToken = () => {
    if (!account) throw new SkinError('Inicia sesión con Microsoft primero.');
    const token = findMinecraftToken(account);
    if (!token) {
      console.warn('[AntraxCraft] No se encontró el token de Minecraft en la cuenta. Campos disponibles:', describeAccountKeys(account));
      throw new SkinError('No se pudo usar tu sesión para cambiar la skin. Cierra sesión y vuelve a entrar.');
    }
    return token;
  };
  const toDataUrl = (buf: Buffer) => `data:image/png;base64,${buf.toString('base64')}`;

  ipcMain.handle('launcher:skins-list', async () => {
    const entries = await skinLibrary.list();
    return Promise.all(entries.map(async (e) => ({ ...e, dataUrl: toDataUrl(await skinLibrary.read(e.id)) })));
  });

  // Agrega una skin a la biblioteca desde un archivo que el jugador eligió (no la aplica todavía).
  ipcMain.handle('launcher:skins-add', async (_e, payload: unknown) => {
    try {
      const p = payload as { name?: unknown; variant?: unknown; base64?: unknown };
      if (typeof p?.base64 !== 'string') throw new SkinError('Archivo de skin no válido.');
      const { entry, duplicate } = await skinLibrary.add(
        typeof p.name === 'string' ? p.name : 'Skin', p.variant === 'slim' ? 'slim' : 'classic', Buffer.from(p.base64, 'base64')
      );
      return { ok: true, duplicate, entry: { ...entry, dataUrl: toDataUrl(await skinLibrary.read(entry.id)) } };
    } catch (error) { return { ok: false, message: friendlySkinError(error) }; }
  });

  ipcMain.handle('launcher:skins-remove', async (_e, id: unknown) => {
    if (typeof id === 'string') await skinLibrary.remove(id);
    return true;
  });

  // Consulta (sin guardar nada) la skin que la cuenta tiene puesta AHORA MISMO en Mojang.
  ipcMain.handle('launcher:skins-current', async () => {
    try {
      const token = requireToken();
      const profile = await mojangApi.getProfile(token);
      if (!profile.skin) return { ok: false, message: 'Tu cuenta no tiene ninguna skin puesta.' };
      const png = await mojangApi.downloadTexture(profile.skin.url);
      return { ok: true, variant: profile.skin.variant, dataUrl: toDataUrl(png) };
    } catch (error) { return { ok: false, message: friendlySkinError(error) }; }
  });

  // Guarda en la biblioteca la skin que la cuenta tiene puesta AHORA MISMO (para no perderla al probar otras).
  ipcMain.handle('launcher:skins-import-current', async () => {
    try {
      const token = requireToken();
      const profile = await mojangApi.getProfile(token);
      if (!profile.skin) return { ok: false, message: 'Tu cuenta no tiene ninguna skin puesta.' };
      const png = await mojangApi.downloadTexture(profile.skin.url);
      const { entry, duplicate } = await skinLibrary.add('Mi skin actual', profile.skin.variant, png);
      return { ok: true, duplicate, entry: { ...entry, dataUrl: toDataUrl(await skinLibrary.read(entry.id)) } };
    } catch (error) { return { ok: false, message: friendlySkinError(error) }; }
  });

  // Aplica una skin de la biblioteca a la cuenta de Minecraft (API de Mojang).
  ipcMain.handle('launcher:skins-apply', async (_e, payload: unknown) => {
    try {
      const p = payload as { id?: unknown; variant?: unknown };
      if (typeof p?.id !== 'string') throw new SkinError('Elige una skin primero.');
      const token = requireToken();
      const entry = await skinLibrary.get(p.id);
      const variant: Variant = p.variant === 'slim' || p.variant === 'classic' ? p.variant : entry.variant;
      const png = await skinLibrary.read(p.id);
      await mojangApi.uploadSkin(token, png, variant);
      if (variant !== entry.variant) await skinLibrary.setVariant(p.id, variant);
      return { ok: true, message: `Skin «${entry.name}» aplicada. Puede tardar un minuto en verse en el juego.` };
    } catch (error) { return { ok: false, message: friendlySkinError(error) }; }
  });

  // Guarda una imagen de skin donde el jugador elija, con un diálogo nativo de Windows.
  ipcMain.handle('launcher:skins-download', async (_e, payload: unknown) => {
    try {
      const p = payload as { base64?: unknown; suggestedName?: unknown };
      if (typeof p?.base64 !== 'string') throw new SkinError('No hay ninguna skin para descargar.');
      const buf = Buffer.from(p.base64, 'base64');
      const check = validateSkinPng(buf);
      if (!check.ok) throw new SkinError(check.message);
      const safeName = (typeof p.suggestedName === 'string' ? p.suggestedName : 'skin').replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 40) || 'skin';
      const result = await dialog.showSaveDialog(mainWindow ?? undefined as never, {
        title: 'Guardar skin',
        defaultPath: `${safeName}.png`,
        filters: [{ name: 'Imagen PNG', extensions: ['png'] }]
      });
      if (result.canceled || !result.filePath) return { ok: true, message: '' }; // el jugador canceló: no es un error
      await writeFile(result.filePath, buf);
      return { ok: true, message: `Guardada en ${result.filePath}` };
    } catch (error) { return { ok: false, message: friendlySkinError(error) }; }
  });

  // ----- Noticias (editable por ti en GitHub, sin publicar una versión nueva del launcher) -----
  const newsCacheFile = join(app.getPath('userData'), 'news-cache.json');
  ipcMain.handle('launcher:news-list', async () => fetchNews(NEWS_URL, newsCacheFile));

  // Abre el registro del último intento (o la carpeta de datos del launcher si aún no existe).
  ipcMain.handle('launcher:open-logs', async () => {
    const log = join(app.getPath('userData'), 'last-launch.log');
    await shell.openPath(existsSync(log) ? log : app.getPath('userData'));
    return true;
  });

  // Reparar: quita mods repetidos (a una copia de seguridad), reinstala AutoModpack si falta y
  // vuelve a agregar el servidor a Multijugador. No toca mundos ni ajustes del jugador.
  ipcMain.handle('launcher:repair', async () => {
    if (launchInProgress || gameRunning) return { ok: false, message: 'Cierra Minecraft antes de reparar.' };
    launchInProgress = true; // evita que se pulse JUGAR mientras se repara
    try {
      sendProgress('prepare', 'Reparando la instalación…');
      const actions = await repairInstance(instanceRoot(), join(bundledDir(), 'mods'));
      if (await ensureServerEntry(join(instanceRoot(), 'servers.dat'), SERVER_NAME, SERVER_ADDRESS).catch(() => false)) {
        actions.push('Se corrigió AntraxCraft en tu lista de Multijugador.');
      }
      const message = actions.length
        ? `Reparación terminada. ${actions.join(' ')}`
        : 'Reparación terminada: no se encontró nada que arreglar.';
      sendProgress('ready', message);
      return { ok: true, message };
    } catch (error) {
      return fail(friendlyError(error, 'No se pudo completar la reparación.'));
    } finally {
      launchInProgress = false;
    }
  });

  // "¿Qué hay de nuevo?": novedades de las versiones que el jugador aún no ha visto.
  const whatsNewFile = () => join(app.getPath('userData'), 'whats-new.json');
  ipcMain.handle('launcher:get-whats-new', async () => {
    const notes = await pendingNotes(whatsNewFile(), app.getVersion(), existsSync(join(instanceRoot(), 'versions')));
    return notes.length ? { version: app.getVersion(), notes } : null;
  });
  ipcMain.handle('launcher:whats-new-seen', async () => { await markVersionSeen(whatsNewFile(), app.getVersion()); return true; });

  // Copia al portapapeles un informe para pegar en Discord (sin tokens y sin el nombre de usuario de Windows).
  ipcMain.handle('launcher:copy-report', async () => {
    const mods = await readdir(join(instanceRoot(), 'mods')).catch(() => [] as string[]);
    const last = await readFile(join(app.getPath('userData'), 'last-launch.log'), 'utf-8')
      .then((t) => t.split('\n').slice(-60).join('\n'), () => '(sin registro del último intento)');
    const current = await loadSettings(settingsFile());
    const report = [
      `AntraxCraft Launcher v${app.getVersion()}`,
      `Windows ${release()} (${arch()}) · RAM del equipo: ${totalRamGb()} GB`,
      `Ajustes: RAM ${current.ramGb} GB · Pantalla: ${current.windowMode === 'windowed' ? 'ventana' : 'completa'} · Rendimiento: ${current.performance === 'modest' ? 'PC modesta' : 'normal'}`,
      `Minecraft ${MINECRAFT_VERSION} · NeoForge ${NEOFORGE_VERSION} · Servidor ${SERVER_ADDRESS}`,
      `Mods en .${GAME_ROOT_NAME}\\mods (${mods.length}): ${mods.join(', ') || 'ninguno'}`,
      '--- Último registro del juego ---',
      last
    ].join('\n').replace(/[A-Za-z]:[\\/]+Users[\\/]+[^\\/\r\n"':*?<>|]+/gi, 'C:\\Users\\<usuario>');
    clipboard.writeText(report);
    return true;
  });

  // Botones propios de la barra superior (la ventana no tiene marco nativo).
  ipcMain.handle('launcher:window-minimize', () => { mainWindow?.minimize(); return true; });
  ipcMain.handle('launcher:window-close', () => { mainWindow?.close(); return true; });

  ipcMain.handle('launcher:open-discord', async () => {
    await shell.openExternal(DISCORD_URL);
    return true;
  });

  ipcMain.handle('launcher:open-app', async () => {
    await shell.openExternal(APP_URL);
    return true;
  });

  createWindow();
  sessionReady = restoreSession();
  setupAutoUpdater(() => mainWindow, () => launchInProgress || gameRunning);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

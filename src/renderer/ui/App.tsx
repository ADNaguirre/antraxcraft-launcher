import { useEffect, useState } from 'react';
import SkinManager from './SkinManager';
import NewsPanel from './NewsPanel';
import Icon from './Icon';

type Status = {stage: string; message: string; gameVersion: string; loader: string; java: string; loggedIn: boolean; playerName: string | null; launcherVersion: string; server: string};
type ServerStatus = {online: boolean; players?: number; max?: number; latencyMs?: number; sample?: string[]};
type Settings = {ramGb: number; windowMode: 'fullscreen' | 'windowed'; performance: 'normal' | 'modest'; presence: boolean; presenceAvailable: boolean; options: number[]; recommendedGb: number; totalGb: number};
type WhatsNew = {version: string; notes: {version: string; title: string; items: string[]}[]};
type UpdateState = {state: 'idle' | 'checking' | 'downloading' | 'ready' | 'uptodate' | 'error' | 'disabled'; version?: string; percent?: number; detail?: string};

const UPDATE_TEXT: Record<string, string> = {
  checking: 'Buscando actualizaciones…',
  uptodate: 'Launcher al día',
  error: 'No se pudo buscar actualizaciones',
  disabled: 'Actualizaciones desactivadas (modo desarrollo)'
};

const STATUS_REFRESH_MS = 30_000;

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [notice, setNotice] = useState('Conectando con el launcher…');
  const [progress, setProgress] = useState<{stage: string; message: string; percent?: number; action?: string} | null>(null);
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState<ServerStatus | null>(null);
  const [update, setUpdate] = useState<UpdateState>({ state: 'idle' });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reportCopied, setReportCopied] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);
  const [showSkins, setShowSkins] = useState(false);
  const [whatsNew, setWhatsNew] = useState<WhatsNew | null>(null);

  useEffect(() => {
    window.antrax.getStatus().then((s) => {
      setStatus(s);
      setNotice(s.message);
    }).catch(() => setNotice('No se pudo consultar el estado del launcher.'));
    const unsubscribe = window.antrax.onProgress((p) => { setProgress(p); setNotice(p.message); setReportCopied(false); });
    return unsubscribe;
  }, []);

  // Novedades: si el launcher se acaba de actualizar, se muestran una sola vez.
  useEffect(() => { window.antrax.getWhatsNew().then(setWhatsNew).catch(() => undefined); }, []);

  function closeWhatsNew() {
    setWhatsNew(null);
    window.antrax.markWhatsNewSeen().catch(() => undefined);
  }

  // Cerrar las novedades con Escape.
  useEffect(() => {
    if (!whatsNew) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeWhatsNew(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [whatsNew]);

  // Estado del servidor: se consulta al abrir y luego cada 30 s.
  useEffect(() => {
    let alive = true;
    const refresh = () => window.antrax.getServerStatus()
      .then((s) => { if (alive) setServer(s); })
      .catch(() => { if (alive) setServer({ online: false }); });
    refresh();
    const id = setInterval(refresh, STATUS_REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  // Actualizaciones del launcher.
  useEffect(() => {
    window.antrax.getUpdate().then(setUpdate).catch(() => undefined);
    return window.antrax.onUpdate(setUpdate);
  }, []);

  // Cerrar Ajustes con Escape.
  useEffect(() => {
    if (!showSettings) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowSettings(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettings]);

  // La lista de jugadores se cierra al hacer clic en cualquier otro lado o con Escape.
  useEffect(() => {
    if (!showPlayers) return;
    const close = () => setShowPlayers(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('click', close); window.removeEventListener('keydown', onKey); };
  }, [showPlayers]);

  async function login() {
    setBusy(true);
    try { const result = await window.antrax.login(); setNotice(result.message); setStatus(await window.antrax.getStatus()); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await window.antrax.logout(); setStatus(await window.antrax.getStatus()); }
    finally { setBusy(false); }
  }

  async function play() {
    setBusy(true);
    try { const result = await window.antrax.play(); setNotice(result.message); }
    finally { setBusy(false); }
  }

  async function installUpdate() {
    const result = await window.antrax.installUpdate();
    if (!result.ok) setNotice(result.message);
  }

  async function openSettings() {
    setSaved(false);
    setReportCopied(false);
    setSettings(await window.antrax.getSettings());
    setShowSettings(true);
  }

  async function changeRam(gb: number) {
    setSettings(await window.antrax.setSettings({ ramGb: gb }));
    setSaved(true);
  }

  async function changePerformance(profile: 'normal' | 'modest') {
    setSettings(await window.antrax.setSettings({ performance: profile }));
    setSaved(true);
  }

  async function changePresence(on: boolean) {
    setSettings(await window.antrax.setSettings({ presence: on }));
    setSaved(true);
  }

  async function changeWindowMode(mode: 'fullscreen' | 'windowed') {
    setSettings(await window.antrax.setSettings({ windowMode: mode }));
    setSaved(true);
  }

  async function repair() {
    if (!window.confirm('¿Reparar la instalación?\n\nSe quitarán los mods repetidos (se guardan en una copia de seguridad) y se revisará AutoModpack. Tus mundos y ajustes no se tocan.')) return;
    setShowSettings(false);
    setBusy(true);
    try { const result = await window.antrax.repair(); setNotice(result.message); }
    finally { setBusy(false); }
  }

  async function copyReport() {
    await window.antrax.copyReport();
    setReportCopied(true);
  }

  const loggedIn = Boolean(status?.loggedIn);
  const percent = progress?.percent === undefined ? undefined : Math.max(0, Math.min(100, progress.percent));
  const dot = server === null ? 'wait' : server.online ? 'on' : 'off';
  const serverText = server === null
    ? 'Consultando servidor…'
    : server.online
      ? `En línea${server.players !== undefined && server.max !== undefined ? ` · ${server.players}/${server.max} jugadores` : ''}${server.latencyMs !== undefined ? ` · ${server.latencyMs} ms` : ''}`
      : 'Servidor sin conexión';
  const names = server?.sample ?? [];

  return (
    <main className="stage">
      <div className="titlebar">
        <span className="titlebar-title">AntraxCraft Launcher</span>
        <div className="titlebar-btns">
          <button className="titlebar-btn" aria-label="Minimizar" onClick={() => window.antrax.minimizeWindow()}>&#x2013;</button>
          <button className="titlebar-btn close" aria-label="Cerrar" onClick={() => window.antrax.closeWindow()}>&#x2715;</button>
        </div>
      </div>
      <div className="shade" />
      <NewsPanel />

      {(update.state === 'downloading' || update.state === 'ready') && (
        <div className="banner" role="status">
          {update.state === 'downloading'
            ? <span>Descargando actualización{update.version ? ` ${update.version}` : ''}… {update.percent ?? 0}%</span>
            : <><span>Nueva versión {update.version} lista</span><button className="btn" onClick={installUpdate}>Actualizar ahora</button></>}
        </div>
      )}

      <div className="status-wrap">
        <button className="status-pill" title="Ver quién está conectado" onClick={(e) => { e.stopPropagation(); setShowPlayers((v) => !v); }}>
          <i className={`dot ${dot}`} />{serverText}
        </button>
        {showPlayers && (
          <div className="players-pop" onClick={(e) => e.stopPropagation()}>
            <b>Jugadores conectados</b>
            {server?.online && (server.players ?? 0) > 0 ? (
              <>
                {names.length > 0 && <ul className="players-list">{names.map((n) => <li key={n}>{n}</li>)}</ul>}
                {names.length === 0 && <p>El servidor no muestra los nombres.</p>}
                {names.length > 0 && (server.players ?? 0) > names.length && <p>Se muestran {names.length} de {server.players}.</p>}
              </>
            ) : <p>{server?.online ? 'Nadie conectado ahora mismo.' : 'No se pudo consultar el servidor.'}</p>}
          </div>
        )}
      </div>
      <div className="top-actions">
        {loggedIn && <button className="btn" onClick={() => setShowSkins(true)}><Icon name="skin" />Skins</button>}
        <button className="btn" onClick={openSettings}><Icon name="settings" />Ajustes</button>
      </div>

      <section className="center">
        {loggedIn
          ? <button className="btn-primary play-btn" onClick={play} disabled={busy}>{!busy && <Icon name="play" />}{busy ? 'Preparando…' : 'JUGAR'}</button>
          : <button className="btn-primary play-btn" onClick={login} disabled={busy}>{busy ? 'Conectando…' : 'Iniciar sesión'}</button>}

        <div className="account">
          {loggedIn
            ? <><span>Jugador: <b>{status?.playerName ?? 'Cuenta conectada'}</b></span><button className="link" onClick={logout} disabled={busy}>Cerrar sesión</button></>
            : <span>Necesitas una cuenta Microsoft con Minecraft Java Edition</span>}
        </div>

        <div className="plaque" role="status" aria-live="polite">{notice}</div>
        {progress?.stage === 'error' && (
          <div className="fix-row">
            {progress.action === 'repair' && <button className="btn" onClick={repair} disabled={busy}>Reparar</button>}
            {progress.action === 'settings' && <button className="btn" onClick={openSettings}>Abrir Ajustes</button>}
            {progress.action === 'report' && <button className="btn" onClick={copyReport}>{reportCopied ? 'Informe copiado ✓' : 'Copiar informe'}</button>}
            <button className="link" onClick={() => window.antrax.openLogs()}>Ver registro</button>
          </div>
        )}
        {percent !== undefined && <div className="track-wrap"><div className="track"><div style={{ width: `${percent}%` }} /></div><span className="track-pct">{Math.round(percent)}%</span></div>}
      </section>

      {/* Una sola fila: los datos ceden espacio a los botones y nunca quedan debajo de ellos. */}
      <div className="bottom-bar">
        <footer className="meta">
          <div>AntraxCraft Launcher v{status?.launcherVersion ?? ''} · Minecraft {status?.gameVersion ?? ''} · {status?.loader ?? ''}</div>
          <div>
            {status?.server ?? ''}
            {UPDATE_TEXT[update.state] && <> · <span title={update.detail}>{UPDATE_TEXT[update.state]}</span></>}
            {(update.state === 'uptodate' || update.state === 'error') && <button className="link meta-link" onClick={() => window.antrax.checkUpdate()}>Buscar ahora</button>}
          </div>
        </footer>
        <div className="bottom-actions">
          <button className="btn" title="Abrir la app de AntraxCraft para el celular" onClick={() => window.antrax.openApp()}><Icon name="phone" />App del celular</button>
          <button className="btn discord-btn" title="Discord de AntraxCraft" onClick={() => window.antrax.openDiscord()}><Icon name="discord" />Discord</button>
        </div>
      </div>

      {whatsNew && (
        <div className="backdrop" onClick={closeWhatsNew}>
          <div className="modal" role="dialog" aria-label="Novedades" onClick={(e) => e.stopPropagation()}>
            <h2>¿Qué hay de nuevo?</h2>
            <p className="hint notes-intro">El launcher se actualizó a la versión {whatsNew.version}.</p>
            {whatsNew.notes.map((n) => (
              <section key={n.version} className="notes">
                <h3>v{n.version} — {n.title}</h3>
                <ul>{n.items.map((item) => <li key={item}>{item}</li>)}</ul>
              </section>
            ))}
            <div className="modal-row">
              <span />
              <button className="btn" onClick={closeWhatsNew} autoFocus>Entendido</button>
            </div>
          </div>
        </div>
      )}

      {showSkins && <SkinManager onClose={() => setShowSkins(false)} />}

      {showSettings && settings && (
        <div className="backdrop" onClick={() => setShowSettings(false)}>
          <div className="modal wide" role="dialog" aria-label="Ajustes" onClick={(e) => e.stopPropagation()}>
            <h2>Ajustes</h2>
            <div className="grid2">
              <div className="field">
                <label htmlFor="ram">Memoria RAM</label>
                <select id="ram" className="select" value={settings.ramGb} onChange={(e) => changeRam(Number(e.target.value))}>
                  {settings.options.map((gb) => (
                    <option key={gb} value={gb}>{gb} GB{gb === settings.recommendedGb ? ' (recomendado)' : ''}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="screen">Modo de pantalla</label>
                <select id="screen" className="select" value={settings.windowMode} onChange={(e) => changeWindowMode(e.target.value as 'fullscreen' | 'windowed')}>
                  <option value="fullscreen">Pantalla completa (1080p)</option>
                  <option value="windowed">Ventana (1280×720)</option>
                </select>
              </div>
            </div>
            <p className="hint">Tu equipo tiene {settings.totalGb} GB. Si el juego va lento o se cierra por falta de memoria, sube la RAM. Dentro del juego, F11 alterna la pantalla completa. Se aplica al pulsar JUGAR.</p>
            <div className="grid2">
              <div className="field">
                <label htmlFor="perf">Rendimiento</label>
                <select id="perf" className="select" value={settings.performance} onChange={(e) => changePerformance(e.target.value as 'normal' | 'modest')}>
                  <option value="normal">Normal</option>
                  <option value="modest">PC modesta (más fluidez)</option>
                </select>
              </div>
              {settings.presenceAvailable && (
                <div className="field">
                  <label htmlFor="presence">Mostrar en Discord</label>
                  <select id="presence" className="select" value={settings.presence ? 'on' : 'off'} onChange={(e) => changePresence(e.target.value === 'on')}>
                    <option value="on">Sí: «Jugando AntraxCraft»</option>
                    <option value="off">No</option>
                  </select>
                </div>
              )}
            </div>
            <p className="hint">PC modesta baja la distancia de render, las partículas y las sombras para ganar FPS; al volver a Normal se restauran tus valores.{settings.totalGb <= 8 ? ` Tu equipo tiene ${settings.totalGb} GB: te recomendamos probarlo.` : ''}</p>
            <div className="divider" />
            <label>Mantenimiento</label>
            <div className="actions">
              <button className="btn" onClick={repair} disabled={busy}>Reparar</button>
              <button className="btn" onClick={copyReport}>{reportCopied ? 'Informe copiado ✓' : 'Copiar informe'}</button>
            </div>
            <p className="hint">Reparar quita mods repetidos y revisa AutoModpack si el juego no abre. El informe se pega en Discord para pedir ayuda: no incluye tu sesión.</p>
            <div className="modal-row">
              <span className="saved">{saved ? 'Guardado ✓' : ''}</span>
              <button className="btn" onClick={() => setShowSettings(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

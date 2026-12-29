import { useEffect, useRef, useState } from 'react';
import { drawSkinFront, drawHead, detectSlim } from './skinRender';

type LiveSkin = { variant: Variant; dataUrl: string };

type Variant = 'classic' | 'slim';
type SkinEntry = { id: string; name: string; variant: Variant; dataUrl: string };

const MAX_SKIN_BYTES = 100_000;

function useImage(src: string | null) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) { setImg(null); return; }
    const el = new Image();
    let alive = true;
    el.onload = () => { if (alive) setImg(el); };
    el.src = src;
    return () => { alive = false; };
  }, [src]);
  return img;
}

function Avatar({ dataUrl, variant, size = 6 }: { dataUrl: string; variant: Variant; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = useImage(dataUrl);
  useEffect(() => { if (img && ref.current) drawSkinFront(ref.current, img, variant, size); }, [img, variant]);
  return <canvas ref={ref} className="skin-live-preview" />;
}

function Thumb({ dataUrl }: { dataUrl: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const img = useImage(dataUrl);
  useEffect(() => { if (img && ref.current) drawHead(ref.current, img); }, [img]);
  return <canvas ref={ref} className="skin-thumb" />;
}

export default function SkinManager({ onClose }: { onClose: () => void }) {
  const [skins, setSkins] = useState<SkinEntry[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveSkin | 'loading' | 'none' | string>('loading');
  const [liveSaved, setLiveSaved] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const current = skins?.find((s) => s.id === selected) ?? null;
  const previewImg = useImage(current?.dataUrl ?? null);

  const refresh = async () => {
    const list = await window.antrax.skinsList();
    setSkins(list);
    if (list.length && !list.some((s) => s.id === selected)) setSelected(list[0].id);
  };
  useEffect(() => { void refresh(); }, []);
  // La skin que tienes puesta AHORA MISMO en tu cuenta, consultada al abrir el panel. Es solo una
  // consulta: no guarda ni cambia nada hasta que pulses «Guardar en mi biblioteca».
  useEffect(() => {
    void window.antrax.skinsCurrent().then((r) => setLive(r.ok ? { variant: r.variant, dataUrl: r.dataUrl } : (r.message.includes('ninguna skin') ? 'none' : r.message)));
  }, []);
  useEffect(() => {
    if (previewImg && current && previewRef.current) drawSkinFront(previewRef.current, previewImg, current.variant);
  }, [previewImg, current]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function addFile(file: File) {
    if (file.size > MAX_SKIN_BYTES) { setNotice('Esa imagen pesa demasiado para ser una skin.'); return; }
    const buf = new Uint8Array(await file.arrayBuffer());
    const base64 = btoa(buf.reduce((s, b) => s + String.fromCharCode(b), ''));
    const name = file.name.replace(/\.png$/i, '').slice(0, 32) || 'Skin';
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('no es una imagen'));
      el.src = URL.createObjectURL(file);
    }).catch(() => null);
    const variant: Variant = img ? (detectSlim(img) ? 'slim' : 'classic') : 'classic';
    setBusy(true);
    try {
      const result = await window.antrax.skinsAdd({ name, variant, base64 });
      if (!result.ok) { setNotice(result.message); return; }
      setNotice(result.duplicate ? 'Esa skin ya estaba en tu biblioteca.' : `Se agregó «${result.entry.name}».`);
      await refresh();
      setSelected(result.entry.id);
    } finally { setBusy(false); }
  }

  // Guarda en la biblioteca la skin que ya se mostró en vivo (sin volver a descargarla de Mojang).
  async function saveLive() {
    if (typeof live !== 'object') return;
    setBusy(true);
    try {
      const base64 = live.dataUrl.split(',')[1] ?? '';
      const result = await window.antrax.skinsAdd({ name: 'Mi skin actual', variant: live.variant, base64 });
      if (!result.ok) { setNotice(result.message); return; }
      setNotice(result.duplicate ? 'Esa skin ya estaba en tu biblioteca.' : 'Se guardó tu skin actual en la biblioteca.');
      setLiveSaved(true);
      await refresh();
      setSelected(result.entry.id);
    } finally { setBusy(false); }
  }

  async function apply() {
    if (!current) return;
    setBusy(true);
    setNotice('Aplicando skin…');
    try {
      const result = await window.antrax.skinsApply({ id: current.id });
      setNotice(result.message);
    } finally { setBusy(false); }
  }

  async function download(dataUrl: string, name: string) {
    const base64 = dataUrl.split(',')[1] ?? '';
    setBusy(true);
    try {
      const result = await window.antrax.skinsDownload({ base64, suggestedName: name });
      if (result.message) setNotice(result.message);
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    if (!window.confirm('¿Quitar esta skin de tu biblioteca? Esto no cambia la skin que tienes puesta ahora en Minecraft.')) return;
    await window.antrax.skinsRemove(id);
    await refresh();
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-label="Skins" onClick={(e) => e.stopPropagation()}>
        <h2>Skins</h2>

        <div className="skin-layout">
          <canvas ref={previewRef} className="skin-preview" />
          <div className="skin-side">
            <p className="hint">Elige una skin de tu biblioteca y pulsa Aplicar para usarla en Minecraft. Puede tardar un minuto en verse en el juego.</p>
            <div className="skin-current-row">
              {live === 'loading' && <span className="hint">Consultando tu skin actual…</span>}
              {live === 'none' && <span className="hint">Tu cuenta no tiene ninguna skin puesta ahora mismo.</span>}
              {typeof live === 'string' && live !== 'loading' && live !== 'none' && <span className="hint">{live}</span>}
              {typeof live === 'object' && (
                <>
                  <Avatar dataUrl={live.dataUrl} variant={live.variant} size={4} />
                  <div>
                    <p className="hint current-label">Tu skin en Minecraft ahora mismo</p>
                    <div className="actions">
                      <button className="mini-btn" onClick={saveLive} disabled={busy || liveSaved}>{liveSaved ? 'Guardada ✓' : 'Guardar en mi biblioteca'}</button>
                      <button className="mini-btn" onClick={() => download(live.dataUrl, 'mi-skin-actual')} disabled={busy}>Descargar a mi PC</button>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="actions">
              <button className="mini-btn" onClick={() => fileInput.current?.click()} disabled={busy}>Subir imagen (PNG)</button>
            </div>
            <input ref={fileInput} type="file" accept="image/png" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void addFile(f); e.target.value = ''; }} />
            <div className="actions">
              <button className="wood-btn skin-apply" onClick={apply} disabled={busy || !current}>Aplicar skin</button>
              {!(typeof live === 'object' && current && live.dataUrl === current.dataUrl) && (
                <button className="mini-btn" onClick={() => current && download(current.dataUrl, current.name)} disabled={busy || !current}>Descargar a mi PC</button>
              )}
            </div>
            {notice && <p className="hint skin-notice">{notice}</p>}
          </div>
        </div>

        <div className="skin-grid">
          {skins === null && <p className="hint">Cargando tu biblioteca…</p>}
          {skins?.length === 0 && <p className="hint">Todavía no tienes skins. Sube una imagen PNG de 64×64 píxeles.</p>}
          {skins?.map((s) => (
            <div key={s.id} className={`skin-card ${s.id === selected ? 'selected' : ''}`} onClick={() => setSelected(s.id)}>
              <Thumb dataUrl={s.dataUrl} />
              <span>{s.name}</span>
              <button className="skin-remove" title="Quitar de la biblioteca" onClick={(e) => { e.stopPropagation(); void remove(s.id); }}>✕</button>
            </div>
          ))}
        </div>

        <div className="modal-row">
          <span />
          <button className="mini-btn" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}

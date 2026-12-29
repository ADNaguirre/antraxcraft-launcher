import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type NewsItem = { id: string; date: string; title: string; body: string; images: { dataUrl: string }[]; videoId: string | null };
type Lightbox = { type: 'image'; src: string } | { type: 'video'; id: string; title: string };

function formatDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return d;
  const [y, m, day] = d.slice(0, 10).split('-');
  return `${day}/${m}/${y}`;
}

/** Panel de noticias acoplado a la pantalla principal (no es una ventana aparte). */
export default function NewsPanel() {
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [lightbox, setLightbox] = useState<Lightbox | null>(null);

  useEffect(() => {
    void window.antrax.newsList().then((r) => { setItems(r.items); setError(r.error); setFromCache(r.fromCache); });
  }, []);

  // Cerrar la vista ampliada con Escape.
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  return (
    <aside className="news-dock">
      <h2>Noticias</h2>
      <div className="news-list">
        {fromCache && <p className="hint news-notice">Mostrando lo último guardado: no se pudo conectar ahora mismo.</p>}
        {error && <p className="hint news-notice">{error}</p>}
        {items === null && <p className="hint">Cargando noticias…</p>}
        {items?.length === 0 && !error && <p className="hint">No hay noticias por el momento.</p>}

        {items?.map((n) => (
          <article key={n.id} className="news-item">
            <header>
              <h3>{n.title}</h3>
              {n.date && <time>{formatDate(n.date)}</time>}
            </header>
            {n.body && <p className="news-body">{n.body}</p>}
            {n.videoId && (
              <div className="news-video">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${n.videoId}`}
                  title={n.title}
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {/* Un clic sobre el video no se puede detectar (es contenido de YouTube, de otro sitio),
                    así que se amplía con este botón en la esquina en vez de con el propio reproductor. */}
                <button className="news-video-expand" title="Ampliar" aria-label="Ampliar video" onClick={() => setLightbox({ type: 'video', id: n.videoId!, title: n.title })}>⤢</button>
              </div>
            )}
            {n.images.length > 0 && (
              <div className="news-images">
                {n.images.map((img, i) => (
                  <img key={i} src={img.dataUrl} alt="" className="news-image-clickable" onClick={() => setLightbox({ type: 'image', src: img.dataUrl })} />
                ))}
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Se dibuja con un portal directamente sobre toda la ventana del launcher (como la ventana
          de "¿Qué hay de nuevo?"), en vez de quedar dentro de este recuadro: el recuadro recorta todo
          lo que se sale de sus bordes, y una vista ampliada no debe quedar encerrada ahí dentro. */}
      {lightbox && createPortal(
        <div className="backdrop lightbox-backdrop" onClick={() => setLightbox(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button className="lightbox-close" aria-label="Cerrar" onClick={() => setLightbox(null)}>✕</button>
            {lightbox.type === 'image' && <img src={lightbox.src} alt="" className="lightbox-image" />}
            {lightbox.type === 'video' && (
              <div className="lightbox-video">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${lightbox.id}?autoplay=1`}
                  title={lightbox.title}
                  allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </aside>
  );
}

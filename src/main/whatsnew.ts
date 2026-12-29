// "¿Qué hay de nuevo?": tras actualizar el launcher, la primera vez que se abre se muestran las novedades.
// Para cada versión nueva, agrega una entrada AL PRINCIPIO de RELEASE_NOTES (la más reciente primero).
import { readFile, writeFile } from 'node:fs/promises';

export interface ReleaseNote { version: string; title: string; items: string[] }

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.9.0',
    title: 'Pantalla renovada',
    items: [
      'Botones nuevos: lisos, con iconos y sin las rayitas ni los marcos de piedra.',
      'Ya no se empalma nada: el aviso debajo de JUGAR, las noticias, los datos de la versión y los botones tienen cada uno su lugar, también con la ventana pequeña.',
      'Discord y «App del celular» ahora están juntos, abajo a la derecha.',
      'Noticias, Ajustes, Skins y Novedades estrenan el mismo diseño, con letra más fácil de leer.'
    ]
  },
  {
    version: '0.8.0',
    title: 'Retoques visuales y app del celular',
    items: [
      'Nuevo botón «App del celular» en la pantalla principal: abre la app de AntraxCraft para que la instales en tu teléfono.',
      'El botón JUGAR tiene un brillo suave y los botones reaccionan mejor al pasar el ratón.',
      'La barra de descarga ahora muestra el porcentaje y un brillo en movimiento.',
      'Las ventanas de Ajustes, Skins y Novedades aparecen con una animación corta.',
      'El indicador del servidor «respira» cuando está en línea, y las noticias se resaltan al pasar el ratón.',
      'Pequeños ajustes de color, bordes y textos para que todo se lea mejor.'
    ]
  },
  {
    version: '0.7.7',
    title: 'Enlace de Discord corregido',
    items: [
      'Corrección: el botón de Discord ahora lleva al servidor oficial de AntraxCraft.'
    ]
  },
  {
    version: '0.7.6',
    title: 'Corrección en las noticias',
    items: [
      'Corrección: al ampliar una imagen o un video de una noticia, ahora se abre sobre toda la ventana del launcher, en vez de quedar encerrado dentro del recuadro.'
    ]
  },
  {
    version: '0.7.5',
    title: 'Noticias más grandes',
    items: [
      'Haz clic en una imagen de una noticia para verla más grande.',
      'En los videos, el botón de la esquina abre el video en un tamaño más grande, dentro del launcher.'
    ]
  },
  {
    version: '0.7.4',
    title: 'Noticias en la pantalla principal',
    items: [
      'Las noticias ya no están en un botón aparte: ahora se ven siempre en la pantalla principal, con su propio scroll.',
      'Las imágenes de las noticias se muestran a todo el ancho del recuadro.',
      'Las noticias ahora pueden incluir un video de YouTube, que se reproduce dentro del propio launcher.'
    ]
  },
  {
    version: '0.7.0',
    title: 'Selector de skins',
    items: [
      'Nuevo botón «Skins» junto a Ajustes: guarda varias skins en tu biblioteca, súbelas desde una imagen PNG de 64×64 o guarda la que tienes puesta ahora, y aplícalas a tu cuenta con un clic.',
      'Al abrir el panel verás de inmediato la skin que tienes puesta en este momento en tu cuenta.',
      'Descarga cualquier skin (la actual o una guardada) a tu PC como archivo PNG.',
      'Vista previa del personaje completo antes de aplicar la skin.',
      'Renombra tus skins guardadas con doble clic sobre el nombre.',
      'Nuevo botón «Capas»: elige cuál usar entre las capas oficiales que ya tiene tu cuenta, o no usar ninguna.'
    ]
  },
  {
    version: '0.6.0',
    title: 'Detector de fallos, rendimiento y más',
    items: [
      'Si Minecraft se cierra de golpe, el launcher revisa qué pasó (mods repetidos, poca memoria, Java, controlador de video…) y te dice cómo arreglarlo, con un botón al lado.',
      'El estado del servidor ahora muestra el ping y, al pulsarlo, quién está conectado.',
      'Nuevo perfil de rendimiento «PC modesta» en Ajustes: baja la distancia de render, las partículas y las sombras para ganar FPS. Al volver a Normal se restauran tus valores.',
      'Discord ahora muestra que estás jugando AntraxCraft, con un botón para unirse al servidor. Puedes desactivarlo en Ajustes.'
    ]
  },
  {
    version: '0.5.2',
    title: 'Nuevo mod',
    items: [
      'El launcher ahora también instala el mod Dungeons Arise: Seven Seas (nuevas estructuras marinas).'
    ]
  },
  {
    version: '0.5.1',
    title: 'Aviso de novedades',
    items: [
      'Después de actualizar, el launcher te muestra esta ventana con lo nuevo de cada versión.'
    ]
  },
  {
    version: '0.5.0',
    title: 'Reparar, modo de pantalla y nombre del servidor',
    items: [
      'Nuevo botón Reparar en Ajustes: quita mods repetidos (los guarda en una copia de seguridad) y revisa AutoModpack. No toca tus mundos ni tus ajustes.',
      'Nueva opción Modo de pantalla en Ajustes: pantalla completa (1080p) o ventana (1280×720).',
      'Nuevo botón Copiar informe en Ajustes: copia un resumen para pegar en Discord si necesitas ayuda. No incluye tu sesión.',
      'El servidor en Multijugador ahora aparece como AntraxCraft en lugar de la IP.'
    ]
  }
];

// Compara "0.5.1" con "0.10.0" número a número. Devuelve <0, 0 o >0.
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

async function readLastSeen(file: string): Promise<string | null> {
  try {
    const v = JSON.parse(await readFile(file, 'utf-8'))?.lastSeenVersion;
    return typeof v === 'string' && /^\d+(\.\d+)*$/.test(v) ? v : null;
  } catch { return null; } // sin archivo o dañado
}

export async function markVersionSeen(file: string, version: string): Promise<void> {
  try { await writeFile(file, JSON.stringify({ lastSeenVersion: version }), 'utf-8'); }
  catch { /* no bloquear el launcher por esto */ }
}

/**
 * Novedades que el jugador aún no ha visto (la más reciente primero).
 * - Instalación nueva (sin registro y sin juego instalado): no se muestra nada; solo se anota la versión.
 * - Sin registro pero con juego instalado (venía de una versión anterior al aviso): solo la versión actual.
 * - Con registro: todas las versiones posteriores a la última vista, hasta la actual.
 */
export async function pendingNotes(file: string, currentVersion: string, hasExistingInstall: boolean): Promise<ReleaseNote[]> {
  const last = await readLastSeen(file);
  if (last === null && !hasExistingInstall) { await markVersionSeen(file, currentVersion); return []; }
  return RELEASE_NOTES.filter((n) =>
    compareVersions(n.version, currentVersion) <= 0 &&
    (last === null ? n.version === currentVersion : compareVersions(n.version, last) > 0)
  );
}

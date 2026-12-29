# Cómo publicar una noticia

El launcher lee el archivo `news.json` directamente de tu repositorio de GitHub, en la rama `main`.
No hace falta publicar una versión nueva del launcher para que una noticia aparezca: desde la v0.7.4
las noticias se ven directamente en la pantalla principal, en el recuadro de la derecha, con scroll
propio si hay varias o si alguna es larga.

## Primeros pasos (una sola vez)
1. Entra a tu repositorio en GitHub: `https://github.com/ADNaguirre/antraxcraft-launcher`.
2. Pulsa **Add file → Create new file** y ponle de nombre exactamente `news.json` (en la raíz, sin carpetas).
3. Pega el contenido de una de las plantillas de abajo y pulsa **Commit changes**, dejando marcado
   "Comprométete directamente en la rama main".

## Estructura general
```json
{
  "items": [
    { ...una noticia... },
    { ...otra noticia... }
  ]
}
```
Cada noticia es un bloque `{ }` dentro de `items`, separado del siguiente por una coma.

## Campos de cada noticia
- **id**: un texto corto y único. Si repites un `id` en dos noticias, el launcher las trata como la misma.
- **date**: en formato `AAAA-MM-DD`. Decide el orden (la más reciente primero), no cuándo se publica.
- **title**: el título.
- **body**: el texto. Usa `\n` para un salto de línea y `\n\n` para un párrafo nuevo. No admite negritas
  ni otro formato, solo texto plano.
- **images**: opcional, hasta 4 por noticia. Direcciones **https** que terminen en una imagen real
  (PNG, JPG, GIF o WEBP), de como máximo 6 MB cada una. Se muestran a todo el ancho del recuadro.
- **video**: opcional, un enlace de YouTube (de cualquier forma: youtube.com/watch?v=, youtu.be/,
  shorts, etc.) o directamente el identificador de 11 caracteres del video. Se reproduce dentro del
  propio launcher. Cualquier otra dirección que no sea de YouTube se ignora sin romper la noticia.

Puedes combinar `images` y `video` en la misma noticia si quieres, aunque lo normal es usar uno u otro.

---

## Plantilla 1 — Solo texto
```json
{
  "id": "2026-12-20-anuncio-navidad",
  "date": "2026-12-20",
  "title": "Mensaje de Navidad",
  "body": "¡Felices fiestas, aventureros! Gracias por acompañarnos este año.",
  "images": []
}
```

## Plantilla 2 — Una sola imagen (sin texto, o con poco)
```json
{
  "id": "2026-12-05-banner-evento",
  "date": "2026-12-05",
  "title": "Evento de invierno",
  "body": "",
  "images": [
    "https://raw.githubusercontent.com/ADNaguirre/antraxcraft-launcher/main/news-images/banner-invierno.png"
  ]
}
```

## Plantilla 3 — Varias imágenes
```json
{
  "id": "2026-12-10-galeria-construccion",
  "date": "2026-12-10",
  "title": "Lo que construyó la comunidad",
  "body": "Algunas de las mejores construcciones de esta semana.",
  "images": [
    "https://raw.githubusercontent.com/ADNaguirre/antraxcraft-launcher/main/news-images/build1.png",
    "https://raw.githubusercontent.com/ADNaguirre/antraxcraft-launcher/main/news-images/build2.png"
  ]
}
```

## Plantilla 4 — Video de YouTube
```json
{
  "id": "2026-12-01-trailer-temporada-1",
  "date": "2026-12-01",
  "title": "Tráiler de la Temporada 1",
  "body": "Mira el avance de lo que se viene.",
  "video": "https://youtu.be/dQw4w9WgXcQ"
}
```
(También funciona con `https://www.youtube.com/watch?v=...`, `.../shorts/...`, o solo el id de 11 caracteres.)

## Cómo subir las imágenes
Crea una carpeta o rama en el repositorio y sube ahí tus imágenes con **Add file → Upload files**.
La dirección de cada imagen queda como:
```
https://raw.githubusercontent.com/ADNaguirre/antraxcraft-launcher/main/news-images/NOMBRE.png
```
(o con el nombre de la rama que hayas usado, si no fue `main`, como ya hiciste con `news-images`.)

## Si algo sale mal
- Una noticia con datos incompletos (sin título y sin texto) se ignora sola, sin afectar a las demás.
- Una imagen que no pese lo correcto, no sea una imagen real, o no sea https, se descarta sin romper
  el resto de la noticia.
- Un enlace de video que no sea de YouTube se ignora: la noticia se muestra igual, sin el video.
- Si el archivo completo queda mal escrito, el launcher sigue mostrando las últimas noticias buenas
  que ya tenía guardadas.

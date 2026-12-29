# Cómo publicar una actualización del launcher

El launcher se actualiza solo con **GitHub Releases**: al abrirse (y cada 4 horas) busca una versión más nueva,
la descarga en segundo plano y muestra el aviso "Nueva versión lista · Actualizar ahora". Si el jugador cierra
el launcher sin pulsar el botón, la actualización se instala igualmente al salir.

## Preparación (una sola vez)
1. Crea una cuenta en github.com y un repositorio **público** (por ejemplo `antraxcraft-launcher`).
   Debe ser público para que el launcher de los jugadores pueda leer las versiones sin ninguna clave.
   Solo guardará los instaladores; no hace falta subir el código.
2. En el proyecto: `npm install electron-updater`
3. En `package.json`, dentro de `"build"` → `"publish"`, reemplaza `TU_USUARIO_DE_GITHUB` y `TU_REPOSITORIO`.
4. Crea un token para subir versiones: GitHub → Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token. Selecciona **solo** ese repositorio y en Permissions → Repository
   permissions pon **Contents: Read and write**. Copia el token (empieza con `github_pat_`).
   **Nunca lo subas a GitHub ni lo compartas.**

## Publicar una versión
1. Sube el número de `"version"` en `package.json` (por ejemplo de `0.4.0` a `0.4.1`). Siempre debe ser MAYOR.
2. En PowerShell, dentro del proyecto:
   ```
   $env:GH_TOKEN="PEGA_AQUI_TU_TOKEN"
   npm run release:win
   ```
   (El token solo vive en esa ventana de PowerShell; al cerrarla desaparece. Nunca lo escribas en este archivo, en el código ni en un chat. Si se filtra, revócalo en GitHub y crea otro.)
3. Se crea y publica la versión en GitHub con tres archivos: el instalador `.exe`, su `.blockmap` y `latest.yml`.
   Los tres son necesarios; si falta `latest.yml` el launcher no detecta nada.

## Importante
- Las versiones anteriores a la 0.4.0 NO tienen actualizador: quien las tenga debe instalar la 0.4.0 a mano una vez.
- En modo desarrollo (`npm run dev`) el actualizador está desactivado a propósito.
- Para probarlo: instala la 0.4.0, publica la 0.4.1 y abre la 0.4.0 instalada: debe aparecer el aviso.
- Si el launcher no encuentra actualizaciones (sin internet, repositorio mal escrito), no muestra ningún error al jugador.

# AntraxCraft Launcher v0.2.3 — servidor configurado

Base Electron + React + TypeScript para Windows 10/11 x64.

## Servidor
`ly06.astrolnodes.net:25613` (editable en `src/main/config.ts`). Al pulsar JUGAR, el juego arranca con `--quickPlayMultiplayer` para entrar directo.

## Configuración incluida
- Minecraft Java 1.21.1.
- NeoForge 21.1.265 (versión indicada para el servidor).
- Java 21 administrado por EML Lib.
- Autenticación oficial Microsoft mediante ventana OAuth de EML Lib.
- Instancia aislada con nombre AntraxCraft.
- AutoModpack bootstrap 4.0.0-beta24 incluido en `resources/` y copiado a la carpeta `mods` de la instancia.
- Limpieza automática de archivos desactivada para evitar borrar el bootstrap, mundos o archivos locales del jugador.

## Requisitos
- Windows 10/11 x64.
- Node.js 20 LTS o superior.
- Cuenta Microsoft con licencia de Minecraft: Java Edition.

## Desarrollo
```bash
npm install
npm run typecheck
npm run dev
```

## Instalador
```bash
npm run dist:win
```
El instalador NSIS queda en `release/`.

## Estado de esta entrega
Esta versión conecta la UI con EML Lib y añade el JAR de AutoModpack. Es una **integración inicial de código**, no una compilación validada en Windows ni una prueba de conexión real al servidor. Antes de distribuirla hay que ejecutar `npm install`, corregir cualquier incompatibilidad de tipos/API que reporte la versión instalada de EML Lib y probar el flujo completo en Windows con una cuenta Microsoft legítima.

AutoModpack solo podrá sincronizar el paquete al entrar a un servidor que tenga AutoModpack configurado y accesible. El launcher no inventa ni configura la dirección del servidor.

## Seguridad y privacidad
- No se solicita ni almacena la contraseña Microsoft.
- El proceso principal realiza OAuth y lanzamiento; el renderer solo usa IPC limitado.
- Los datos de cuenta permanecen en memoria durante la sesión de la aplicación; puede ser necesario iniciar sesión de nuevo al reiniciar el launcher.
- La instancia de AntraxCraft es independiente de otras instalaciones de Minecraft.

## Pendiente antes de producción
1. Confirmar que el servidor realmente usa NeoForge 21.1.265 y AutoModpack beta24.
2. Probar ruta real de la instancia y ubicación del bootstrap con EML Lib en Windows.
3. Validar descarga de Java, NeoForge, login y lanzamiento completo.
4. Configurar la dirección del servidor y comprobar que AutoModpack descarga el conjunto de mods.
5. Añadir almacenamiento seguro de sesión, actualizador, noticias y estado del servidor.

## Bloqueo conocido (v0.2.2)
La instalación de NeoForge con EML Lib no está confirmada: su documentación asocia los loaders a EML AdminTool o a un JSON de modpack alojado, y los campos `loader`/`storage` usados en `src/main/index.ts` no aparecen documentados. Ejecuta `npm install && npm run typecheck` y revisa los errores antes de seguir. Si EML no resuelve NeoForge sin backend, se migrará a otra librería.

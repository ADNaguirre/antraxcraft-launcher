// Configuración central del launcher. Cambia aquí los datos del servidor.
export const SERVER_HOST = 'ly06.astrolnodes.net';
export const SERVER_PORT = 25613;
export const SERVER_ADDRESS = `${SERVER_HOST}:${SERVER_PORT}`;

export const GAME_ROOT_NAME = 'AntraxCraft';
export const MINECRAFT_VERSION = '1.21.1';
export const NEOFORGE_VERSION = '21.1.265';
export const SERVER_NAME = 'AntraxCraft';
export const DISCORD_URL = 'https://discord.gg/Znj8DVereC';
export const APP_URL = 'https://adnaguirre.github.io/antraxcraft-app/'; // app del celular

// --- Comprobaciones antes de jugar ---
export const CONNECTIVITY_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';
export const MIN_FREE_GB_FIRST_INSTALL = 6; // Minecraft + Java + NeoForge + mods del servidor
export const MIN_FREE_GB = 1.5;             // actualizaciones posteriores

// --- Noticias dentro del launcher ---
// JSON alojado en el repositorio: lo editas desde la web de GitHub, sin publicar una versión nueva.
export const NEWS_URL = 'https://raw.githubusercontent.com/ADNaguirre/antraxcraft-launcher/main/news.json';

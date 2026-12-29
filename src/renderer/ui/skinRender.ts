// Dibujo de una skin de Minecraft (vista frontal) a partir de su textura PNG de 64×64 (o 64×32).
// Sin dependencias: se recortan las partes de la textura con canvas, sin suavizado, para ver los píxeles.
export type SkinVariant = 'classic' | 'slim';

function part(ctx: CanvasRenderingContext2D, img: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, s: number, flip = false) {
  if (flip) {
    ctx.save();
    ctx.translate((dx + sw) * s, dy * s);
    ctx.scale(-1, 1);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw * s, sh * s);
    ctx.restore();
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx * s, dy * s, sw * s, sh * s);
  }
}

/** Cuerpo completo de frente. El canvas queda de (16 × scale) por (32 × scale). */
export function drawSkinFront(canvas: HTMLCanvasElement, img: HTMLImageElement, variant: SkinVariant, scale = 8) {
  canvas.width = 16 * scale;
  canvas.height = 32 * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const modern = img.naturalHeight >= 64;      // las skins de 64×32 (antiguas) no tienen capa exterior ni brazo/pierna izquierdos
  const armW = variant === 'slim' ? 3 : 4;
  const rightArmX = variant === 'slim' ? 1 : 0; // brazo derecho del jugador: a la izquierda de la imagen
  const leftArmX = 12;

  // Capa base
  part(ctx, img, 4, 20, 4, 12, 4, 20, scale);                                              // pierna derecha
  modern ? part(ctx, img, 20, 52, 4, 12, 8, 20, scale) : part(ctx, img, 4, 20, 4, 12, 8, 20, scale, true); // pierna izquierda
  part(ctx, img, 20, 20, 8, 12, 4, 8, scale);                                              // torso
  part(ctx, img, 44, 20, armW, 12, rightArmX, 8, scale);                                   // brazo derecho
  modern ? part(ctx, img, 36, 52, armW, 12, leftArmX, 8, scale) : part(ctx, img, 44, 20, armW, 12, leftArmX, 8, scale, true); // brazo izquierdo
  part(ctx, img, 8, 8, 8, 8, 4, 0, scale);                                                 // cabeza

  // Capa exterior (pantalón, chaqueta, mangas y sombrero). Las skins del formato antiguo (64×32)
  // no tienen segunda capa: esa zona de la imagen no representa un sombrero y se debe ignorar.
  if (modern) {
    part(ctx, img, 4, 36, 4, 12, 4, 20, scale);
    part(ctx, img, 4, 52, 4, 12, 8, 20, scale);
    part(ctx, img, 20, 36, 8, 12, 4, 8, scale);
    part(ctx, img, 44, 36, armW, 12, rightArmX, 8, scale);
    part(ctx, img, 52, 52, armW, 12, leftArmX, 8, scale);
    part(ctx, img, 40, 8, 8, 8, 4, 0, scale);
  }
}

/** Solo la cara (con sombrero), para las miniaturas de la biblioteca. */
export function drawHead(canvas: HTMLCanvasElement, img: HTMLImageElement, scale = 6) {
  canvas.width = 8 * scale;
  canvas.height = 8 * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  part(ctx, img, 8, 8, 8, 8, 0, 0, scale);
  part(ctx, img, 40, 8, 8, 8, 0, 0, scale);
}

/** Una skin "delgada" (Alex) deja transparente la última columna de la espalda del brazo derecho. */
export function detectSlim(img: HTMLImageElement): boolean {
  if (img.naturalHeight < 64) return false;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(55, 20, 1, 12).data;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false;
  return true;
}

/** La parte visible de una capa (textura 64×32): un panel de 10×16 en x=12, y=1. */
export function drawCapeBack(canvas: HTMLCanvasElement, img: HTMLImageElement, scale = 8) {
  canvas.width = 10 * scale;
  canvas.height = 16 * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  part(ctx, img, 12, 1, 10, 16, 0, 0, scale);
}

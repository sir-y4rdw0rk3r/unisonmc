// Shared mapping between page scroll position and in-game height (Y).
// The page is a vertical slice of the world: the hero is the surface (Y 64),
// the very bottom of the page is bedrock (Y -64).

export type Geo = { surface: number; bottom: number; B: number };

// Blocks are a whole number of pixels per texel of a 16×16 texture:
// 48px (3px texels) on wide screens, 32px (2px texels) on phones.
export const blockSize = (w: number) => (w >= 900 ? 48 : 32);

export function measure(): Geo {
  const B = blockSize(window.innerWidth);
  const hero = document.getElementById("hero");
  const r = hero?.getBoundingClientRect();
  const surface = (r ? r.bottom + window.scrollY : window.innerHeight) - 3 * B;
  const bottom = Math.max(surface + 1, document.documentElement.scrollHeight);
  return { surface, bottom, B };
}

/** 0 at the surface, 1 at the bottom of the page. */
export const depthFraction = (docY: number, g: Geo) =>
  Math.min(1, Math.max(0, (docY - g.surface) / (g.bottom - g.surface)));

export function worldY(docY: number, g: Geo) {
  if (docY < g.surface) return 64 + Math.round((g.surface - docY) / g.B);
  return Math.round(64 - depthFraction(docY, g) * 128);
}

export function layerOf(docY: number, g: Geo) {
  if (docY < g.surface) return "поверхность";
  const f = depthFraction(docY, g);
  if (f < 0.04) return "земля";
  if (f < 0.5) return "камень";
  if (f < 0.95) return "глубинный сланец";
  return "бедрок";
}

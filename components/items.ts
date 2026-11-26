// What you can dig up, and how long each block takes to break.
import { B_DEEP, B_DIRT, B_GRASS, B_LEAVES, B_LOG, B_STONE, B_BEDROCK, T, buildAtlas } from "./textures";

export type ItemKey =
  | "dirt" | "wood" | "stone" | "deep" | "coal" | "iron" | "copper" | "gold" | "redstone" | "lapis" | "diamond";

export const ORE_KEYS: (ItemKey | "")[] = ["", "coal", "iron", "copper", "gold", "redstone", "lapis", "diamond"];

export const ITEMS: Record<ItemKey, { name: string; type: number; ore: number }> = {
  dirt: { name: "Земля", type: B_DIRT, ore: 0 },
  wood: { name: "Дерево", type: B_LOG, ore: 0 },
  stone: { name: "Камень", type: B_STONE, ore: 0 },
  deep: { name: "Глубинный сланец", type: B_DEEP, ore: 0 },
  coal: { name: "Уголь", type: B_STONE, ore: 1 },
  iron: { name: "Железо", type: B_STONE, ore: 2 },
  copper: { name: "Медь", type: B_STONE, ore: 3 },
  gold: { name: "Золото", type: B_DEEP, ore: 4 },
  redstone: { name: "Редстоун", type: B_DEEP, ore: 5 },
  lapis: { name: "Лазурит", type: B_DEEP, ore: 6 },
  diamond: { name: "Алмаз", type: B_DEEP, ore: 7 },
};

export const ITEM_ORDER: ItemKey[] = ["dirt", "wood", "stone", "deep", "coal", "iron", "copper", "gold", "redstone", "lapis", "diamond"];

export function itemFor(type: number, ore: number): ItemKey | null {
  if (ore) return (ORE_KEYS[ore] || null) as ItemKey | null;
  if (type === B_GRASS || type === B_DIRT) return "dirt";
  if (type === B_STONE) return "stone";
  if (type === B_DEEP) return "deep";
  if (type === B_LOG) return "wood";
  return null; // leaves drop nothing
}

/** Break time in ms. Infinity = can't be broken, 0 = not a block. */
export function breakTime(type: number, ore: number): number {
  if (type === B_BEDROCK) return Infinity;
  if (type === B_LEAVES) return 250;
  if (type === B_GRASS || type === B_DIRT) return 450;
  if (type === B_LOG) return 750;
  if (type === B_STONE) return ore ? 1100 : 850;
  if (type === B_DEEP) return ore ? 1600 : 1300;
  return 0;
}

/** Item icons as data URLs, built from the same textures as the world. */
export function itemIcons(): Record<ItemKey, string> {
  const atlas = buildAtlas();
  const c = document.createElement("canvas");
  c.width = T;
  c.height = T;
  const ctx = c.getContext("2d")!;
  const out = {} as Record<ItemKey, string>;
  for (const key of ITEM_ORDER) {
    const { type, ore } = ITEMS[key];
    const tex = ore ? atlas.ores[type][ore][0] : atlas.blocks[type][0];
    const img = ctx.createImageData(T, T);
    for (let i = 0; i < T * T; i++) {
      img.data[i * 4] = tex[i * 3];
      img.data[i * 4 + 1] = tex[i * 3 + 1];
      img.data[i * 4 + 2] = tex[i * 3 + 2];
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    out[key] = c.toDataURL();
  }
  return out;
}

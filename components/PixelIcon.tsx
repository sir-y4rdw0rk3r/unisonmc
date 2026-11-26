import type { IconName } from "@/lib/content";

// 8×8 pixel art. Each character maps to a colour in the palette; "." is empty.
const icons: Record<IconName, { map: string[]; pal: Record<string, string> }> = {
  guild: {
    map: ["kkkkkkkk", "krrggrrk", "krrggrrk", "kggggggk", "krrggrrk", ".krggrk.", "..krrk..", "...kk..."],
    pal: { k: "#1e293b", r: "#ef4444", g: "#fbbf24" },
  },
  voice: {
    map: ["...kk...", "..kwwk..", "..kwwk..", "..kwwk..", "k.kwwk.k", "k..kk..k", ".k....k.", "..kkkk.."],
    pal: { k: "#5eead4", w: "#e2e8f0" },
  },
  skin: {
    map: ["pppppppp", "pppppppp", "pssssssp", "swwsswws", "sbwsswbs", "ssssssss", "ssmmmmss", "ssssssss"],
    pal: { p: "#7c3aed", s: "#f2c79e", w: "#ffffff", b: "#1d4ed8", m: "#9a5b3c" },
  },
  xray: {
    map: ["ggdggggg", "gccgggdg", "gccggggg", "ggggcgdg", "gdgccggg", "ggggccgg", "gcggggdg", "gggggggg"],
    pal: { g: "#7b7f86", d: "#5d6168", c: "#5eead4" },
  },
  log: {
    map: [".kkkk...", "k....k..", "k.ww.k..", "k.w..k..", "k....k..", ".kkkkk..", ".....kk.", "......kk"],
    pal: { k: "#fbbf24", w: "#ffffff" },
  },
  chat: {
    map: ["kkkkkkkk", "kwwwwwwk", "kwbwbwbk", "kwwwwwwk", "kkkwkkkk", "..kk....", ".k......", "........"],
    pal: { k: "#60a5fa", w: "#e0f2fe", b: "#1e3a8a" },
  },
  world: {
    map: ["....s...", "...sws..", "..sgggs.", ".sgggggs", "sggrgggg", "grrrrggg", "rrrrrrrg", "rrrrrrrr"],
    pal: { s: "#e2e8f0", w: "#ffffff", g: "#5bbf3a", r: "#7b5a3a" },
  },
  lock: {
    map: ["..kkkk..", ".k....k.", ".k....k.", "gggggggg", "gggkkggg", "gggkkggg", "ggggkggg", "gggggggg"],
    pal: { k: "#cbd5e1", g: "#f59e0b" },
  },
  map: {
    map: ["pppppppp", "pggbbggp", "pgggbbgp", "pgrggbgp", "pggggbbp", "pbbggggp", "pggbbgrp", "pppppppp"],
    pal: { p: "#d6b98c", g: "#5bbf3a", b: "#3b82f6", r: "#ef4444" },
  },
  trophy: {
    map: ["gggggggg", "ggyyyygg", ".gyyyyg.", "..gyyg..", "...gg...", "...gg...", "..gggg..", ".kkkkkk."],
    pal: { g: "#fbbf24", y: "#fde68a", k: "#78350f" },
  },
};

export default function PixelIcon({ name, className }: { name: IconName; className?: string }) {
  const { map, pal } = icons[name];
  const rects: React.ReactNode[] = [];
  map.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== ".") rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={pal[ch]} />);
    }),
  );
  return (
    <svg className={className} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      {rects}
    </svg>
  );
}

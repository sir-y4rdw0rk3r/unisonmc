"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ITEMS, ITEM_ORDER, itemIcons, type ItemKey } from "./items";

// Hotbar with everything you've dug up, loot that flies into it, and
// achievement toasts. Saved in this browser only.

type Counts = Partial<Record<ItemKey, number>>;
type Toast = { id: number; title: string; text: string; icon: ItemKey };

const ACHIEVEMENTS: Record<string, { title: string; text: string; icon: ItemKey }> = {
  first: { title: "Каменный век", text: "Добудь первый блок", icon: "dirt" },
  wood: { title: "Лесоруб", text: "Сруби дерево", icon: "wood" },
  deep: { title: "Глубже некуда?", text: "Добудь глубинный сланец", icon: "deep" },
  diamond: { title: "Алмазы!", text: "Найди алмаз", icon: "diamond" },
  miner: { title: "Шахтёр", text: "Добудь 50 блоков", icon: "stone" },
  bedrock: { title: "Не выйдет", text: "Попробуй сломать бедрок", icon: "deep" },
};

const load = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};

export default function Inventory() {
  const [counts, setCounts] = useState<Counts>({});
  const [icons, setIcons] = useState<Record<ItemKey, string> | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [bump, setBump] = useState<ItemKey | null>(null);
  const got = useRef<Record<string, boolean>>({});
  const countsRef = useRef<Counts>({});
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIcons(itemIcons());
    const c = load<Counts>("unison:inv", {});
    countsRef.current = c;
    setCounts(c);
    got.current = load("unison:ach", {});
  }, []);

  const achieve = useCallback((key: string) => {
    if (got.current[key]) return;
    got.current[key] = true;
    save("unison:ach", got.current);
    const a = ACHIEVEMENTS[key];
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, ...a }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  useEffect(() => {
    const onLoot = (e: Event) => {
      const { item, x, y } = (e as CustomEvent<{ item: ItemKey | null; x: number; y: number }>).detail;
      const total = Object.values(countsRef.current).reduce((a, b) => a + (b ?? 0), 0) + 1;
      if (total === 1) achieve("first");
      if (total >= 50) achieve("miner");
      if (!item) return;
      if (item === "wood") achieve("wood");
      if (item === "deep") achieve("deep");
      if (item === "diamond") achieve("diamond");

      const next = { ...countsRef.current, [item]: (countsRef.current[item] ?? 0) + 1 };
      countsRef.current = next;
      setCounts(next);
      save("unison:inv", next);

      // Fly the item into its slot
      requestAnimationFrame(() => {
        const slot = barRef.current?.querySelector<HTMLElement>(`[data-item="${item}"]`);
        const src = icons?.[item];
        if (!slot || !src) return;
        const s = slot.getBoundingClientRect();
        const el = document.createElement("img");
        el.src = src;
        el.className = "loot";
        el.style.left = `${x - 12}px`;
        el.style.top = `${y - 12}px`;
        document.body.appendChild(el);
        const dx = s.left + s.width / 2 - x, dy = s.top + s.height / 2 - y;
        el.animate(
          [
            { transform: "translate(0,0) scale(1)", opacity: 1 },
            { transform: `translate(${dx * 0.3}px, ${dy * 0.3 - 60}px) scale(1.1)`, opacity: 1, offset: 0.35 },
            { transform: `translate(${dx}px, ${dy}px) scale(.7)`, opacity: 0.6 },
          ],
          { duration: 650, easing: "cubic-bezier(.4,0,.6,1)" },
        ).onfinish = () => {
          el.remove();
          setBump(item);
          setTimeout(() => setBump(null), 160);
        };
      });
    };
    const onEvent = (e: Event) => {
      const { kind } = (e as CustomEvent<{ kind: string }>).detail;
      if (kind === "bedrock") achieve("bedrock");
    };
    window.addEventListener("unison:loot", onLoot);
    window.addEventListener("unison:event", onEvent);
    return () => {
      window.removeEventListener("unison:loot", onLoot);
      window.removeEventListener("unison:event", onEvent);
    };
  }, [achieve, icons]);

  const reset = () => {
    countsRef.current = {};
    setCounts({});
    save("unison:inv", {});
    window.dispatchEvent(new Event("unison:reset"));
  };

  const owned = ITEM_ORDER.filter((k) => (counts[k] ?? 0) > 0);

  return (
    <>
      {icons && owned.length > 0 && (
        <div className="inv" ref={barRef} aria-label="Инвентарь">
          {owned.map((k) => (
            <div key={k} className={`inv__slot${bump === k ? " bump" : ""}`} data-item={k} title={ITEMS[k].name}>
              <img src={icons[k]} alt={ITEMS[k].name} />
              <span>{counts[k]}</span>
            </div>
          ))}
          <button className="inv__reset" onClick={reset} title="Засыпать все ямы и очистить инвентарь">
            ×
          </button>
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast-ach">
            {icons && <img src={icons[t.icon]} alt="" />}
            <div>
              <p className="toast-ach__label">Достижение получено</p>
              <p className="toast-ach__title">{t.title}</p>
              <p className="toast-ach__text">{t.text}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

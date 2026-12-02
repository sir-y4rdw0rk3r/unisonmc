"use client";

import { useEffect, useState } from "react";
import { depthFraction, layerOf, measure, worldY } from "@/lib/depth";

type Section = { id: string; label: string };

// Fixed altimeter, like the F3 screen: current Y, current layer, and a
// list of sections with the height each one sits at. Also fills every
// [data-depth] label on the page with that section's Y.
export default function DepthMeter({ sections }: { sections: Section[] }) {
  const [y, setY] = useState<number | null>(null);
  const [layer, setLayer] = useState("");
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [active, setActive] = useState("");
  // At the very top the header row is on screen; the compact meter hides there
  // on narrow screens so it never covers the Discord / Telegram links.
  const [atTop, setAtTop] = useState(true);

  useEffect(() => {
    let tops: { id: string; top: number }[] = [];
    let g = measure();
    let lastElsh = -1;
    let raf = 0;
    const shaft = document.querySelector<HTMLElement>(".shaft");

    const remeasure = () => {
      g = measure();
      const m: Record<string, number> = {};
      tops = sections
        .map((s) => {
          const el = document.getElementById(s.id);
          if (!el) return null;
          const top = el.getBoundingClientRect().top + window.scrollY;
          m[s.id] = worldY(top, g);
          return { id: s.id, top };
        })
        .filter(Boolean) as typeof tops;
      setMarks(m);
      document.querySelectorAll<HTMLElement>("[data-depth]").forEach((el) => {
        const v = m[el.dataset.depth!];
        if (v !== undefined) el.textContent = `Y ${v}`;
      });
      update();
    };

    // Runs at most once per frame and touches no layout: geometry is cached.
    const update = () => {
      raf = 0;
      setAtTop(window.scrollY < 90);
      const mid = window.scrollY + window.innerHeight * 0.5;
      setY(worldY(mid, g));
      setLayer(layerOf(mid, g));
      // Heading letters change their element shape the deeper you dig.
      // Whole steps only, scoped to the shaft, so styles recalc ~14 times per page.
      const elsh = Math.round(2 + depthFraction(mid, g) * 14);
      if (elsh !== lastElsh && shaft) {
        lastElsh = elsh;
        shaft.style.setProperty("--elsh", String(elsh));
      }
      let cur = "";
      for (const t of tops) if (t.top <= mid) cur = t.id;
      setActive(cur);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    let timer = 0;
    const onResize = () => {
      clearTimeout(timer);
      timer = window.setTimeout(remeasure, 150);
    };

    remeasure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(document.body);
    document.fonts?.ready.then(remeasure);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [sections]);

  return (
    <aside className={atTop ? "depth depth--top" : "depth"} aria-label="Навигация по глубине">
      <div className="depth__now">
        <span className="depth__y">
          Y <b>{y ?? 64}</b>
        </span>
        <span className="depth__layer">{layer || "поверхность"}</span>
      </div>
      <nav className="depth__list">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className={s.id === active ? "on" : undefined}>
            <span>{marks[s.id] ?? ""}</span>
            {s.label}
          </a>
        ))}
      </nav>
    </aside>
  );
}

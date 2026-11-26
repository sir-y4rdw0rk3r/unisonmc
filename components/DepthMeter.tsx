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

  useEffect(() => {
    let tops: { id: string; top: number }[] = [];

    const remeasure = () => {
      const g = measure();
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

    const update = () => {
      const g = measure();
      const mid = window.scrollY + window.innerHeight * 0.5;
      setY(worldY(mid, g));
      setLayer(layerOf(mid, g));
      // Heading letters change their element shape the deeper you dig.
      document.documentElement.style.setProperty("--elsh", (2 + depthFraction(mid, g) * 14).toFixed(2));
      let cur = "";
      for (const t of tops) if (t.top <= mid) cur = t.id;
      setActive(cur);
    };

    remeasure();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", remeasure);
    const ro = new ResizeObserver(remeasure);
    ro.observe(document.body);
    document.fonts?.ready.then(remeasure);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", remeasure);
      ro.disconnect();
    };
  }, [sections]);

  return (
    <aside className="depth" aria-label="Навигация по глубине">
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

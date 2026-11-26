"use client";

import { useEffect, useState } from "react";
import { commandGroups, site } from "@/lib/content";

/* ---------- Nav with mobile burger ---------- */
export function Nav() {
  const [open, setOpen] = useState(false);
  const links = [
    ["#about", "О сервере"],
    ["#features", "Фишки"],
    ["#join", "Как зайти"],
    ["#roadmap", "Ивенты"],
    ["#rules", "Правила"],
    ["#faq", "FAQ"],
  ];
  return (
    <header className="nav" id="top">
      <div className="wrap nav__inner">
        <a href="#top" className="logo">
          <span className="logo__cube" aria-hidden="true" />
          <span>UNISON<b>MC</b></span>
        </a>
        <nav className={`nav__links${open ? " open" : ""}`}>
          {links.map(([href, label]) => (
            <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>
          ))}
        </nav>
        <a className="btn btn--small btn--discord" href={site.links.discord}>Discord</a>
        <button className="nav__burger" aria-label="Меню" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
      </div>
    </header>
  );
}

/* ---------- IP box + live server status ---------- */
type Status =
  | { state: "loading" }
  | { state: "online"; online: number; max: number; version?: string }
  | { state: "offline" };

export function IpAndStatus() {
  const [toast, setToast] = useState(false);
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(`https://api.mcsrvstat.us/3/${site.ip}`, { signal: ctrl.signal });
        clearTimeout(timer);
        const d = await res.json();
        if (!alive) return;
        if (d.online) setStatus({ state: "online", online: d.players?.online ?? 0, max: d.players?.max ?? site.slots, version: d.version });
        else setStatus({ state: "offline" });
      } catch {
        if (alive) setStatus({ state: "offline" });
      }
    };
    load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(site.ip);
    } catch {
      const t = document.createElement("textarea");
      t.value = site.ip;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setToast(true);
    setTimeout(() => setToast(false), 1800);
  };

  const text =
    status.state === "loading" ? "Проверяем сервер…"
    : status.state === "online" ? `Онлайн: ${status.online} / ${status.max} игроков`
    : "Сервер сейчас offline";

  return (
    <>
      <div className="ip">
        <span className="ip__label">IP</span>
        <code className="ip__value">{site.ip}</code>
        <button className="ip__copy" onClick={copy}>Скопировать</button>
      </div>
      <div className="status" data-state={status.state} aria-live="polite">
        <span className="status__dot" />
        <span className="status__text">{text}</span>
      </div>
      <div className={`toast${toast ? " show" : ""}`} role="status">IP скопирован!</div>
    </>
  );
}

/* ---------- Countdown to season opening ---------- */
export function Countdown() {
  const target = new Date(site.openingDate).getTime();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const diff = now === null ? 0 : Math.max(0, target - now);
  const started = now !== null && diff === 0;
  const parts = [
    [Math.floor(diff / 864e5), "дней"],
    [Math.floor(diff / 36e5) % 24, "часов"],
    [Math.floor(diff / 6e4) % 60, "минут"],
    [Math.floor(diff / 1e3) % 60, "секунд"],
  ] as const;
  const date = new Date(target).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Almaty" });

  return (
    <div className="countdown">
      <p className="countdown__label">{started ? "Сезон 1 уже идёт!" : "До открытия сезона"}</p>
      <div className="countdown__grid">
        {parts.map(([v, l]) => (
          <div key={l}>
            <b suppressHydrationWarning>{now === null ? "--" : String(v).padStart(2, "0")}</b>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <p className="countdown__note">{started ? "Заходи: unisonmc.online" : `Старт ${date}, 18:00 по Костанаю`}</p>
    </div>
  );
}

/* ---------- Command cheat sheet tabs ---------- */
export function CommandTabs() {
  const [active, setActive] = useState(commandGroups[0].id);
  const group = commandGroups.find((g) => g.id === active)!;
  return (
    <>
      <div className="tabs" role="tablist">
        {commandGroups.map((g) => (
          <button key={g.id} role="tab" className="tab" aria-selected={g.id === active} onClick={() => setActive(g.id)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="cmds" role="tabpanel">
        {group.items.map(([c, d]) => (
          <div className="cmd" key={c}>
            <code>{c}</code>
            <span>{d}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- Scroll reveal ---------- */
export function Reveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}

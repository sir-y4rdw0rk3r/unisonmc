"use client";

import { useEffect, useState } from "react";
import { commandGroups, site } from "@/lib/content";

/* ---------- IP box + live server status ---------- */
type Status =
  | { state: "loading" }
  | { state: "online"; online: number; max: number }
  | { state: "offline" };

export function IpAndStatus() {
  const [copied, setCopied] = useState(false);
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
        if (d.online) setStatus({ state: "online", online: d.players?.online ?? 0, max: d.players?.max ?? site.slots });
        else setStatus({ state: "offline" });
      } catch {
        if (alive) setStatus({ state: "offline" });
      }
    };
    load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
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
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const text =
    status.state === "loading" ? "проверяю сервер…"
    : status.state === "online" ? `онлайн ${status.online} из ${status.max}`
    : "сервер выключен";

  return (
    <div className="join">
      <button className="ip" onClick={copy} aria-label={`Скопировать адрес ${site.ip}`}>
        <span className="ip__value">{site.ip}</span>
        <span className="ip__hint">{copied ? "скопировано" : "нажми, чтобы скопировать"}</span>
      </button>
      <p className="status" data-state={status.state} aria-live="polite">
        <span className="status__dot" />
        {text}
      </p>
    </div>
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
    [Math.floor(diff / 864e5), "д"],
    [Math.floor(diff / 36e5) % 24, "ч"],
    [Math.floor(diff / 6e4) % 60, "м"],
    [Math.floor(diff / 1e3) % 60, "с"],
  ] as const;
  const date = new Date(target).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Asia/Almaty" });

  return (
    <div className="countdown">
      <p className="countdown__label">{started ? "сервер открыт" : `открытие ${date}, 18:00`}</p>
      {!started && (
        <p className="countdown__time" suppressHydrationWarning>
          {parts.map(([v, l]) => (
            <span key={l}>
              <b>{now === null ? "--" : String(v).padStart(2, "0")}</b>
              {l}
            </span>
          ))}
        </p>
      )}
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

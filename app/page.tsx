import PixelIcon from "@/components/PixelIcon";
import Underground from "@/components/Underground";
import DepthMeter from "@/components/DepthMeter";
import Inventory from "@/components/Inventory";
import { CommandTabs, Countdown, IpAndStatus } from "@/components/Interactive";
import { chatDemo, facts, faq, features, rules, site } from "@/lib/content";

const sections = [
  { id: "about", label: "сервер" },
  { id: "features", label: "что есть" },
  { id: "join", label: "как зайти" },
  { id: "commands", label: "команды" },
  { id: "rules", label: "правила" },
  { id: "faq", label: "вопросы" },
];

export default function Home() {
  return (
    <>
      <Underground />
      <DepthMeter sections={sections} />
      <Inventory />

      <header className="hero" id="hero">
        <div className="topbar">
          <span className="logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sapling.png" alt="" className="logo__mark" width={443} height={960} />
            UNISON<b>MC</b>
          </span>
          <nav>
            <a href={site.links.discord} target="_blank" rel="noopener noreferrer">Discord</a>
            <a href={site.links.telegram} target="_blank" rel="noopener noreferrer">Telegram</a>
          </nav>
        </div>
        <div className="hero__content">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/sapling.png" alt="" className="hero__mark" width={443} height={960} />
          <h1 className="hero__title">UNISON<span>MC</span></h1>
          <p className="hero__sub">Ванильный Minecraft-сервер. Один мир на всех.</p>
          <IpAndStatus />
        </div>
        <a href="#about" className="dig">
          листай вниз, будем копать
          <small>или зажми мышь на любом блоке и добудь его</small>
          <span aria-hidden="true">↓</span>
        </a>
      </header>

      <main className="shaft">
        <section id="about" className="pocket pocket--l">
          <p className="ylabel" data-depth="about">Y</p>
          <h2>Что это за сервер</h2>
          <div className="about">
            <div>
              <p>
                Мы сделали его, чтобы играть вместе с друзьями. Обычное выживание, как в одиночке, только вокруг люди,
                которых ты знаешь.
              </p>
              <p>
                Плагины стоят только для защиты и удобства. Механики не трогали: фермы, торговые залы и дюп TNT
                работают как в ванили.
              </p>
              <p>
                Попасть можно по заявке: напиши свой ник в Telegram <a className="link" href={site.links.apply} target="_blank" rel="noopener noreferrer">{site.applyHandle}</a>.
              </p>
            </div>
            <div>
              <dl className="facts">
                {facts.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <Countdown />
            </div>
          </div>
        </section>

        <section id="features" className="pocket pocket--r">
          <p className="ylabel" data-depth="features">Y</p>
          <h2>Что есть на сервере</h2>
          <ul className="features">
            {features.map((f) => (
              <li key={f.title}>
                <PixelIcon name={f.icon} className="features__icon" />
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <figure className="chatdemo">
            <div className="chatdemo__window">
              {chatDemo.map((m, i) => (
                <p key={i}>
                  <span className={m.ch === "Г" ? "ch ch--g" : "ch"}>[{m.ch}]</span>{" "}
                  <span className="nick">{m.nick}</span>: {m.text}
                </p>
              ))}
              <p className="chatdemo__input">
                !<span className="caret" />
              </p>
            </div>
            <figcaption>[Л] видят только те, кто рядом. [Г] видит весь сервер.</figcaption>
          </figure>
        </section>

        <section id="join" className="pocket pocket--l">
          <p className="ylabel" data-depth="join">Y</p>
          <h2>Как зайти</h2>
          <ol className="steps">
            <li>
              <h3>Поставь Minecraft Java {site.version}</h3>
              <p>Подойдёт любой лаунчер. Хочешь голосовой чат, сразу выбирай Fabric {site.version}.</p>
            </li>
            <li>
              <h3>Подай заявку</h3>
              <p>Напиши свой ник в Telegram <a className="link" href={site.links.apply} target="_blank" rel="noopener noreferrer">{site.applyHandle}</a>. Когда добавят в вайтлист, можно заходить.</p>
            </li>
            <li>
              <h3>Добавь сервер</h3>
              <p>
                Сетевая игра → Добавить сервер → <code>{site.ip}</code>
              </p>
            </li>
            <li>
              <h3>Зарегистрируйся</h3>
              <p>
                Первый раз <code>/register пароль пароль</code>, потом <code>/login пароль</code>.
              </p>
            </li>
          </ol>
          <p className="note">
            <b>Голос.</b> Мод Simple Voice Chat для Fabric {site.version} с Modrinth, в папку <code>mods</code>.
            Меню на <kbd>V</kbd>. Без мода тоже можно играть.
          </p>
          <p className="warn">Пароль от сервера никому не говори. Админы его не спрашивают.</p>
        </section>

        <section id="commands" className="pocket pocket--r">
          <p className="ylabel" data-depth="commands">Y</p>
          <h2>Команды</h2>
          <CommandTabs />
        </section>

        <section id="rules" className="pocket pocket--l">
          <p className="ylabel" data-depth="rules">Y</p>
          <h2>Правила</h2>
          <p className="lead">
            Первый раз поговорим, второй раз предупреждение, дальше бан. Решает администрация, жалобы пиши админам в личку.
          </p>
          <ol className="rules">
            {rules.map((r) => (
              <li key={r.title}>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="faq" className="pocket pocket--r">
          <p className="ylabel" data-depth="faq">Y</p>
          <h2>Вопросы</h2>
          <div className="faq">
            {faq.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <footer className="pocket pocket--c bedrock">
          <p className="ylabel">Y -60</p>
          <p className="bedrock__title">Дальше бедрок. Копать некуда.</p>
          <p className="bedrock__ip">
            Возвращайся наверх и заходи: <code>{site.ip}</code>
          </p>
          <nav className="bedrock__links">
            <a href="#hero">наверх</a>
            <a href={site.links.discord} target="_blank" rel="noopener noreferrer">Discord</a>
            <a href={site.links.telegram} target="_blank" rel="noopener noreferrer">Telegram</a>
          </nav>
          <p className="bedrock__legal">
            Не связан с Mojang Studios и Microsoft. Minecraft является товарным знаком Mojang Synergies AB.
          </p>
        </footer>
      </main>
    </>
  );
}

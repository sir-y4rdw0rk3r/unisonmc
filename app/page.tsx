import PixelIcon from "@/components/PixelIcon";
import WorldCanvas from "@/components/WorldCanvas";
import { CommandTabs, Countdown, IpAndStatus, Nav } from "@/components/Interactive";
import { chatDemo, facts, faq, features, rules, site } from "@/lib/content";

export default function Home() {
  return (
    <>
      <Nav />

      <section className="hero">
        <WorldCanvas />
        <div className="hero__shade" />
        <div className="wrap hero__content">
          <h1 className="hero__title">UNISON<span>MC</span></h1>
          <p className="hero__sub">Ванильный Minecraft-сервер для учеников NIS Костанай</p>
          <IpAndStatus />
          <div className="hero__cta">
            <a href="#join" className="btn btn--primary">Как зайти</a>
            <a href="#rules" className="link">Правила</a>
          </div>
        </div>
      </section>

      <section className="section" id="about">
        <div className="wrap about">
          <div className="about__text">
            <h2 className="h2">Что это за сервер</h2>
            <p>
              Мы сделали его, чтобы играть своей школой. Обычное выживание, как в одиночке, только вокруг люди,
              которых ты знаешь.
            </p>
            <p>
              Плагины стоят только для защиты и удобства: пароль на аккаунт, логи блоков, скины, голосовой чат.
              Механики не трогали, так что фермы, торговые залы и дюп TNT работают как в ванили.
            </p>
            <p>
              Попасть можно по заявке в <a className="link" href={site.links.discord}>Discord</a>. Нужны ник, имя и класс.
            </p>
          </div>
          <aside className="about__side">
            <dl className="facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <Countdown />
          </aside>
        </div>
      </section>

      <section className="section section--alt" id="features">
        <div className="wrap">
          <h2 className="h2">Что есть на сервере</h2>
          <div className="features">
            {features.map((f) => (
              <div className="feature" key={f.title}>
                <PixelIcon name={f.icon} className="feature__icon" />
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </div>
            ))}
          </div>

          <figure className="chatdemo">
            <div className="chatdemo__window">
              {chatDemo.map((m, i) => (
                <p key={i}>
                  <span className={m.ch === "Г" ? "ch ch--g" : "ch"}>[{m.ch}]</span> <span className="nick">{m.nick}</span>: {m.text}
                </p>
              ))}
              <p className="chatdemo__input">!<span className="caret" /></p>
            </div>
            <figcaption>Так выглядит чат. [Л] видят только игроки рядом, [Г] весь сервер.</figcaption>
          </figure>
        </div>
      </section>

      <section className="section" id="join">
        <div className="wrap narrow">
          <h2 className="h2">Как зайти</h2>
          <ol className="steps">
            <li>
              <h3>Поставь Minecraft Java {site.version}</h3>
              <p>Подойдёт любой лаунчер. Хочешь голосовой чат, сразу выбирай Fabric {site.version}.</p>
            </li>
            <li>
              <h3>Подай заявку</h3>
              <p>Напиши в Discord ник, имя и класс. Когда тебя добавят в вайтлист, можно заходить.</p>
            </li>
            <li>
              <h3>Добавь сервер</h3>
              <p>Сетевая игра → Добавить сервер → <code>{site.ip}</code></p>
            </li>
            <li>
              <h3>Зарегистрируйся</h3>
              <p>При первом входе напиши <code>/register пароль пароль</code>, потом каждый раз <code>/login пароль</code>.</p>
            </li>
          </ol>

          <div className="note">
            <PixelIcon name="voice" className="note__icon" />
            <p>
              <b>Голосовой чат.</b> Скачай Simple Voice Chat для Fabric {site.version} на Modrinth и кинь в папку{" "}
              <code>mods</code>. Настройки открываются на <kbd>V</kbd>. Без мода играть тоже можно.
            </p>
          </div>
          <p className="warn">Пароль от сервера никому не говори. Админы его никогда не спрашивают.</p>
        </div>
      </section>

      <section className="section section--alt" id="commands">
        <div className="wrap narrow">
          <h2 className="h2">Команды</h2>
          <CommandTabs />
        </div>
      </section>

      <section className="section" id="rules">
        <div className="wrap narrow">
          <h2 className="h2">Правила</h2>
          <p className="lead">
            Их немного. За нарушение сначала предупреждение, потом бан на срок, потом навсегда. За гриф и читы
            можно сразу получить бан.
          </p>
          <ol className="rules">
            {rules.map((r) => (
              <li key={r.title}>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--alt" id="faq">
        <div className="wrap narrow">
          <h2 className="h2">Вопросы</h2>
          <div className="faq">
            {faq.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="wrap footer__inner">
          <div>
            <a href="#top" className="logo">
              <span className="logo__cube" aria-hidden="true" />
              <span>UNISON<b>MC</b></span>
            </a>
            <p className="muted">Сервер учеников NIS Костанай</p>
          </div>
          <nav className="footer__links">
            <a href={site.links.discord}>Discord</a>
            <a href={site.links.telegram}>Telegram</a>
            <a href="#rules">Правила</a>
          </nav>
          <p className="muted small footer__legal">
            Не связан с Mojang Studios и Microsoft. Minecraft является товарным знаком Mojang Synergies AB.
          </p>
        </div>
      </footer>
    </>
  );
}

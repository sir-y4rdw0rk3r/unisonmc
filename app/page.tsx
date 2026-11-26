import PixelIcon from "@/components/PixelIcon";
import WorldCanvas from "@/components/WorldCanvas";
import { CommandTabs, Countdown, IpAndStatus, Nav, Reveal } from "@/components/Interactive";
import { faq, features, roadmap, rules, site } from "@/lib/content";

export default function Home() {
  return (
    <>
      <Nav />

      <section className="hero">
        <WorldCanvas />
        <div className="hero__shade" />
        <div className="wrap hero__content">
          <p className="tag">Сезон 1 · Ванилла · {site.version}</p>
          <h1 className="hero__title">UNISON<span>MC</span></h1>
          <p className="hero__sub">
            Ванильное выживание для учеников <b>NIS Костанай</b>.<br />
            Строим, торгуем, объединяемся в гильдии — честно и без доната.
          </p>
          <IpAndStatus />
          <div className="hero__cta">
            <a href="#join" className="btn btn--primary">Как зайти</a>
            <a href="#features" className="btn btn--ghost">Что внутри</a>
          </div>
        </div>
      </section>

      <section className="stats">
        <div className="wrap stats__grid">
          <div className="stat"><b>{site.slots}</b><span>слотов</span></div>
          <div className="stat"><b>{site.version}</b><span>версия Java</span></div>
          <div className="stat"><b>10k</b><span>блоков мир</span></div>
          <div className="stat"><b>0</b><span>доната</span></div>
        </div>
      </section>

      <section className="section" id="about">
        <div className="wrap about">
          <div className="about__text reveal">
            <h2 className="h2">Свой сервер <span>для своих</span></h2>
            <p>
              UNISONMC — сервер, сделанный учениками для учеников. Здесь нет приватов за деньги, китов и
              «вип-статусов». Только ванильный Minecraft, где всё решают твои руки и твоя команда.
            </p>
            <p>
              Все ванильные механики на месте: фермы, дюп TNT, торговые залы жителей, редстоун. А от
              читеров и гриферов защищают анти-Xray и запись каждого блока.
            </p>
            <ul className="checks">
              <li>Только ученики NIS Костанай</li>
              <li>Можно играть без лицензии</li>
              <li>Активная модерация и честные правила</li>
            </ul>
          </div>
          <div className="about__card pixel-card reveal">
            <Countdown />
          </div>
        </div>
      </section>

      <section className="section section--alt" id="features">
        <div className="wrap">
          <h2 className="h2 center">Что тебя ждёт</h2>
          <p className="lead center">Ванильный геймплей и немного удобства, которое не ломает игру.</p>
          <div className="features">
            {features.map((f) => (
              <article className="feature reveal" key={f.title}>
                <PixelIcon name={f.icon} className="feature__icon" />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
                <small>{f.note}</small>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="join">
        <div className="wrap">
          <h2 className="h2 center">Как зайти за 4 шага</h2>
          <ol className="steps">
            <li className="step reveal">
              <span className="step__num">1</span>
              <h3>Запусти лаунчер</h3>
              <p>Подойдёт любой лаунчер. Выбери версию <b>{site.version}</b>. Нужен голосовой чат — ставь <b>Fabric {site.version}</b>.</p>
            </li>
            <li className="step reveal">
              <span className="step__num">2</span>
              <h3>Добавь сервер</h3>
              <p>«Сетевая игра» → «Добавить» → адрес <code>{site.ip}</code></p>
            </li>
            <li className="step reveal">
              <span className="step__num">3</span>
              <h3>Зарегистрируйся</h3>
              <p>При первом входе напиши в чат:<br /><code>/register пароль пароль</code><br />Потом входи через <code>/login пароль</code></p>
            </li>
            <li className="step reveal">
              <span className="step__num">4</span>
              <h3>Поставь скин</h3>
              <p><code>/skin set НикЛицензии</code><br />или <code>/skin url ссылка.png</code></p>
            </li>
          </ol>

          <div className="voice pixel-card reveal">
            <PixelIcon name="voice" className="voice__icon" />
            <div>
              <h3>Голосовой чат (по желанию)</h3>
              <p>
                Скачай мод <b>Simple Voice Chat</b> для Fabric {site.version} с Modrinth и положи в папку{" "}
                <code>mods</code>. Слышно тех, кто рядом, а в меню <kbd>V</kbd> можно создать группу для своей
                гильдии. Без мода играть можно, просто без голоса.
              </p>
            </div>
          </div>
          <p className="warn">⚠️ Никому не говори свой пароль. Администрация никогда его не спросит.</p>
        </div>
      </section>

      <section className="section section--alt" id="commands">
        <div className="wrap">
          <h2 className="h2 center">Шпаргалка команд</h2>
          <CommandTabs />
        </div>
      </section>

      <section className="section" id="roadmap">
        <div className="wrap">
          <h2 className="h2 center">Ивенты сезона</h2>
          <p className="lead center">Каждый месяц что-то новое. Следи за анонсами в Discord.</p>
          <div className="roadmap">
            {roadmap.map((e, i) => (
              <div className="road reveal" key={e.title}>
                <div className="road__marker"><PixelIcon name={i === 3 ? "trophy" : i === 0 ? "world" : i === 1 ? "guild" : "xray"} /></div>
                <span className="road__date">{e.date}</span>
                <h3>{e.title}</h3>
                <p>{e.text}</p>
              </div>
            ))}
          </div>

          <a className="maplink pixel-card reveal" href={site.links.map}>
            <PixelIcon name="map" className="maplink__icon" />
            <div>
              <h3>Онлайн-карта мира <span className="soon">скоро</span></h3>
              <p>3D-карта сервера прямо в браузере: смотри постройки, базы гильдий и где сейчас игроки.</p>
            </div>
            <span className="maplink__arrow" aria-hidden="true">→</span>
          </a>
        </div>
      </section>

      <section className="section section--alt" id="rules">
        <div className="wrap narrow">
          <h2 className="h2 center">Правила</h2>
          <p className="lead center">Коротко: играй честно и уважай других.</p>
          <div className="rules">
            {rules.map((r, i) => (
              <div className="rule reveal" key={r.title}>
                <span className="rule__n">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="punish">
            <div><b>1</b><span>Предупреждение</span></div>
            <div><b>2</b><span>Бан на 1–7 дней</span></div>
            <div><b>3</b><span>Перманентный бан</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="faq">
        <div className="wrap narrow">
          <h2 className="h2 center">Частые вопросы</h2>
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

      <section className="cta">
        <div className="wrap cta__inner pixel-card reveal">
          <h2 className="h2">Залетай в сообщество</h2>
          <p>Новости, ивенты, поиск команды и заявки в вайтлист — в Discord и Telegram.</p>
          <div className="hero__cta">
            <a className="btn btn--primary" href={site.links.discord}>Discord</a>
            <a className="btn btn--ghost" href={site.links.telegram}>Telegram</a>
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
            <p className="muted">Сервер учеников NIS Костанай · {site.ip}</p>
          </div>
          <p className="muted small">
            UNISONMC не связан с Mojang Studios или Microsoft. Minecraft — товарный знак Mojang Synergies AB.
          </p>
        </div>
      </footer>

      <Reveal />
    </>
  );
}

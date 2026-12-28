import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { flushSync } from "react-dom";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import {
  Archive as Box,
  Clock3,
  FolderOpen,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  ScanSearch,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Users,
  X,
} from "lucide-react";

import "./style.css";
import {
  Locale,
  Logo,
  Brand,
  Busy,
  Skeleton,
  Still,
  useStill,
  errorText,
  Tabs,
  toTop,
  useText,
  type Lang,
} from "./ui";
import { WindowControls } from "./chrome";
import {
  desktop,
  discover,
  empty,
  fresh,
  sources,
  summary,
  type Summary,
  type Source,
  type Entry,
  type Found,
  type Query,
} from "./model";
import { Welcome, Privacy, Language, type Folder } from "./vault";
import { Importer } from "./importer";
import { Archive, Context, Dashboard } from "./archive";
import { Wrapped } from "./wrapped";
import { Palette } from "./palette";
import { People, Sensitive } from "./insight";
const glass = desktop && navigator.userAgent.includes("Windows");
document.documentElement.classList.toggle("glass", glass);

function Root() {
  const [lang, language] = useState<Lang>(
    (localStorage.lang ?? navigator.language).startsWith("fr") ? "fr" : "en",
  );
  // Windows can turn animations off. The choice made here wins over the system.
  const [still, calm] = useState(
    localStorage.motion
      ? localStorage.motion === "off"
      : matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [dark, theme] = useState(
    localStorage.theme
      ? localStorage.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("still", still);
    // The Windows backdrop takes its tint from the window theme.
    if (glass) getCurrentWindow().setTheme(dark ? "dark" : "light");
  }, [lang, dark, still]);
  return (
    <Locale.Provider value={lang}>
      <Still.Provider value={still}>
        <MotionConfig reducedMotion={still ? "always" : "never"}>
          <App
            move={(on) => {
              localStorage.motion = on ? "on" : "off";
              calm(!on);
            }}
            language={(l) => {
              language(l);
              localStorage.lang = l;
            }}
            dark={dark}
            toggle={() => {
              localStorage.theme = dark ? "light" : "dark";
              const swap = () => {
                document.documentElement.classList.toggle("dark", !dark);
                flushSync(() => theme(!dark));
              };
              if ("startViewTransition" in document && !still)
                document.startViewTransition(swap);
              else swap();
            }}
          />
        </MotionConfig>
      </Still.Provider>
    </Locale.Provider>
  );
}
type Screen =
  | "overview"
  | "search"
  | "timeline"
  | "people"
  | "sensitive"
  | "wrapped"
  | "privacy"
  | "settings";
function App({
  language,
  dark,
  toggle,
  move,
}: {
  language: (l: Lang) => void;
  dark: boolean;
  toggle: () => void;
  move: (on: boolean) => void;
}) {
  const { t } = useText(),
    still = useStill();
  const [info, locate] = useState<[string, boolean]>(),
    [mode, start] = useState<"locked" | "demo" | "vault">(
      desktop ? "locked" : "demo",
    );
  const [screen, navigate] = useState<Screen>("overview"),
    [collapsed, collapse] = useState(false),
    [mobile, menu] = useState(false);
  const [data, load] = useState<{ all: Summary; s: Summary; prev?: Summary }>(),
    [selection, choose] = useState(""),
    [revision, rev] = useState(0),
    [error, fail] = useState("");
  const [query, filter] = useState<Query>(empty),
    [row, open] = useState<Entry>(),
    [adding, show] = useState(false),
    [folder, watch] = useState<Folder>(null);
  const [palette, find] = useState(false),
    [over, hover] = useState(false),
    [dropped, drop] = useState(0),
    [auto, allow] = useState(localStorage.auto === "1"),
    [news, tell] = useState<Found[]>([]);
  const told = useRef(new Set<number>());
  const automate = (on: boolean) => {
    localStorage.auto = on ? "1" : "0";
    allow(on);
  };
  const year = selection || data?.all.years[0] || "";
  // Keep the loaded year on screen until the next one arrives, then animate.
  const shown = data?.s.days[0]?.day.slice(0, 4) || year;
  const demo = mode === "demo",
    active = mode !== "locked",
    annual = screen === "overview" || screen === "wrapped";
  const nav = [
    ["overview", LayoutDashboard, t("Overview", "Vue d’ensemble")],
    ["search", Search, t("Search", "Recherche")],
    ["timeline", Clock3, t("Timeline", "Chronologie")],
    ["people", Users, t("People", "Personnes")],
    ["sensitive", ScanSearch, t("Sensitive data", "Données sensibles")],
    ["wrapped", Sparkles, "Digital Wrapped"],
    ["privacy", ShieldCheck, t("Privacy", "Confidentialité")],
    ["settings", Settings, t("Settings", "Paramètres")],
  ] as const;
  const title = nav.find(([id]) => id === screen)![2];
  const change = (page: Screen, opts: Partial<Query> = {}) => {
    menu(false);
    filter({ ...empty, ...opts });
    navigate(page);
    toTop();
  };
  function refresh() {
    rev((r) => r + 1);
    choose("");
    load(undefined);
    open(undefined);
  }
  async function leave() {
    if (!desktop) {
      window.location.href = "./site.html";
      return;
    }
    await invoke("lock");
    start("locked");
    locate(undefined);
    show(false);
    watch(null);
    tell([]);
    told.current.clear();
    change("overview");
    refresh();
  }
  useEffect(() => {
    if (!active) {
      invoke<[string, boolean]>("location")
        .then(locate)
        .catch((e) => fail(String(e)));
      return;
    }
    let alive = true;
    fail("");
    async function init() {
      const all = data?.all ?? (await summary(demo, ""));
      const y = all.years.includes(selection)
        ? selection
        : (all.years[0] ?? "");
      const s = y ? await summary(demo, y) : all;
      const prev = all.years.includes(String(+y - 1))
        ? await summary(demo, String(+y - 1))
        : undefined;
      if (alive) {
        load({ all, s, prev });
      }
    }
    init().catch((e) => {
      if (alive) fail(String(e));
    });
    return () => {
      alive = false;
    };
  }, [mode, selection, revision]);
  useEffect(() => {
    // Look for new exports after unlocking and each time the window comes back.
    if (!desktop || mode !== "vault" || !auto || adding) return;
    let alive = true,
      last = 0;
    const look = () => {
      if (Date.now() - last < 15000) return;
      last = Date.now();
      discover()
        .then((list) => {
          const add = fresh(list).filter((f) => !told.current.has(f.id));
          if (alive && add.length) tell(add);
        })
        .catch(() => {});
    };
    look();
    window.addEventListener("focus", look);
    return () => {
      alive = false;
      window.removeEventListener("focus", look);
    };
  }, [mode, auto, adding, folder]);
  const hush = () => {
    news.forEach((f) => told.current.add(f.id));
    tell([]);
  };
  useEffect(() => {
    if (!desktop) return;
    const un = listen<"over" | "out" | "drop">("drag", ({ payload }) => {
      hover(payload === "over" && active);
      if (payload === "drop" && active) {
        show(true);
        drop((n) => n + 1);
      }
    });
    return () => {
      un.then((fn) => fn());
    };
  }, [active]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!active || document.querySelector("dialog:modal")) return;
      if (e.key === "Escape") menu(false);
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        if (k === "k") {
          e.preventDefault();
          find(true);
        }
        if (k === "i") {
          e.preventDefault();
          show(true);
        }
        if (k === "l" && desktop) {
          e.preventDefault();
          leave();
        }
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  if (!active)
    return info ? (
      <Welcome
        exists={info[1]}
        language={language}
        start={(demo, fresh) => {
          start(demo ? "demo" : "vault");
          show(!!fresh);
        }}
      />
    ) : error ? (
      <main className="welcome">
        <header data-tauri-drag-region="deep">
          <Logo />
          <div className="fill" />
          <WindowControls />
        </header>
        <p role="alert">{errorText(error, t)}</p>
      </main>
    ) : (
      <Busy />
    );
  const pill = (
    <motion.i
      layoutId="nav"
      transition={{ type: "spring", stiffness: 460, damping: 38 }}
    />
  );
  const link = ([id, Icon, label]: (typeof nav)[number]) => (
    <button
      key={id}
      title={label}
      aria-current={
        screen === id && !(id === "timeline" && query.source)
          ? "page"
          : undefined
      }
      onClick={() => change(id)}
    >
      {screen === id && !(id === "timeline" && query.source) && pill}
      <Icon />
      <span>{label}</span>
    </button>
  );
  return (
    <div
      className={
        "shell " +
        (collapsed ? "collapsed " : "") +
        (mobile ? "mobileOpen" : "")
      }
    >
      {mobile && (
        <button
          className="shade"
          aria-label={t("Close menu", "Fermer le menu")}
          onClick={() => menu(false)}
        />
      )}
      <header className="toolbar" data-tauri-drag-region="deep">
        <Logo fly />
        <button
          className="icon desktop"
          aria-label={t("Toggle sidebar", "Basculer le menu")}
          onClick={() => collapse(!collapsed)}
        >
          <PanelLeft />
        </button>
        <button
          className="icon mobile"
          aria-label={t("Open menu", "Ouvrir le menu")}
          onClick={() => menu(true)}
        >
          <Menu />
        </button>
        <div className="fill" />
        <button
          className="topSearch"
          aria-label={t("Search history", "Chercher dans l’historique")}
          onClick={() => find(true)}
        >
          <Search size={17} />
          <span>
            {t("Search all your apps…", "Chercher dans toutes vos applis…")}
          </span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="fill" />
        <button
          className="icon"
          title={
            dark ? t("Light mode", "Mode clair") : t("Dark mode", "Mode sombre")
          }
          onClick={toggle}
        >
          {dark ? <Sun /> : <Moon />}
        </button>
        <button className="primary" onClick={() => show(true)}>
          <Plus size={18} />
          {t("Import data", "Importer")}
        </button>
        <WindowControls />
      </header>
      <aside>
        <nav>{nav.slice(0, 6).map(link)}</nav>
        <div className="groupLabel">{t("Platforms", "Plateformes")}</div>
        <nav>
          {sources
            .filter((p) => data?.all.days.some((d) => d.source === p))
            .map((p) => (
              <button
                title={p}
                aria-current={
                  screen === "timeline" && query.source === p
                    ? "page"
                    : undefined
                }
                key={p}
                onClick={() => change("timeline", { source: p })}
              >
                {screen === "timeline" && query.source === p && pill}
                <Brand source={p} />
                <span>{p}</span>
              </button>
            ))}
          <button onClick={() => show(true)}>
            <Plus />
            <span>{t("Add an app", "Ajouter une appli")}</span>
          </button>
        </nav>
        <div className="fill" />
        <nav>{nav.slice(6).map(link)}</nav>
        <button
          className="identity"
          onClick={leave}
          title={
            demo
              ? t("Exit demo", "Quitter la démo")
              : t("Lock vault", "Verrouiller")
          }
        >
          <Box />
          <span>
            <b>
              {demo
                ? t("Demo mode", "Mode démo")
                : t("Personal vault", "Coffre personnel")}
            </b>
            <small>
              {demo
                ? t("Fictional data", "Données fictives")
                : t("Lock vault", "Verrouiller")}
            </small>
          </span>
          {demo ? <LogOut size={16} /> : <LockKeyhole size={16} />}
        </button>
      </aside>
      <div className="sheet">
        <main>
          <div className="heading">
            <h1>{title}</h1>
            {annual && data?.all.years.length ? (
              <Tabs
                id="year"
                label={t("Year", "Année")}
                value={year}
                set={choose}
                items={[...data.all.years]
                  .reverse()
                  .map((y) => ({ id: y, text: y }))}
              />
            ) : null}
          </div>
          <motion.div
            className="page"
            key={screen}
            initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          >
            {error ? (
              <div role="alert">
                {errorText(error, t)}{" "}
                <button className="outline" onClick={refresh}>
                  {t("Try again", "Réessayer")}
                </button>
              </div>
            ) : !data ? (
              annual ? (
                <Skeleton />
              ) : (
                <Busy />
              )
            ) : annual && !data.s.first ? (
              <section className="blank rise">
                <FolderOpen />
                <h2>{t("Start your archive", "Créez votre archive")}</h2>
                <p>
                  {t(
                    "Import an export from any of the 15 supported apps to see your activity.",
                    "Importez l’export d’une des 15 applis compatibles pour afficher votre activité.",
                  )}
                </p>
                <button className="primary" onClick={() => show(true)}>
                  <Upload size={17} />
                  {t("Import data", "Importer")}
                </button>
              </section>
            ) : screen === "overview" ? (
              <Dashboard
                {...data}
                previous={data.prev}
                year={shown}
                demo={demo}
                open={open}
                go={(opts) => change("timeline", opts)}
              />
            ) : screen === "wrapped" ? (
              <Wrapped
                all={data.all}
                selectYear={choose}
                s={data.s}
                previous={data.prev}
                year={shown}
                demo={demo}
              />
            ) : screen === "search" || screen === "timeline" ? (
              <Archive
                demo={demo}
                q={query}
                set={filter}
                open={open}
                timeline={screen === "timeline"}
              />
            ) : screen === "people" ? (
              <People demo={demo} go={(opts) => change("timeline", opts)} />
            ) : screen === "sensitive" ? (
              <Sensitive demo={demo} open={open} />
            ) : screen === "privacy" ? (
              <Privacy
                demo={demo}
                location={info?.[0] ?? ""}
                all={data.all}
                leave={leave}
                refresh={refresh}
                folder={folder}
                change={watch}
                auto={auto}
                automate={automate}
              />
            ) : (
              <section className="settings rise">
                <h2>{t("Preferences", "Préférences")}</h2>
                <div className="choice">
                  {t("Language", "Langue")}
                  <div className="ml-auto">
                    <Language set={language} />
                  </div>
                </div>
                <label className="choice">
                  {t("Dark mode", "Mode sombre")}
                  <input
                    type="checkbox"
                    className="ml-auto"
                    checked={dark}
                    onChange={toggle}
                  />
                </label>
                <label className="choice">
                  {t("Animations", "Animations")}
                  <input
                    type="checkbox"
                    className="ml-auto"
                    checked={!still}
                    onChange={(e) => move(e.target.checked)}
                  />
                </label>
                <h2>{t("Shortcuts", "Raccourcis")}</h2>
                <div className="choice">
                  {t("Search", "Rechercher")}
                  <kbd>Ctrl K</kbd>
                </div>
                <div className="choice">
                  {t("Import data", "Importer")}
                  <kbd>Ctrl I</kbd>
                </div>
                {desktop && (
                  <div className="choice">
                    {t("Lock vault", "Verrouiller")}
                    <kbd>Ctrl L</kbd>
                  </div>
                )}
                <p>
                  {t(
                    "Dates and times use UTC, except in Your week. Comparisons use only imported records from the previous calendar year.",
                    "Dates et heures en UTC, sauf dans Votre semaine. Les comparaisons utilisent uniquement les données importées de l’année civile précédente.",
                  )}
                </p>
                <p>Dayfold 0.4.2 · MIT</p>
                <button className="outline" onClick={leave}>
                  {demo
                    ? t("Exit demo", "Quitter la démo")
                    : t("Lock vault", "Verrouiller")}
                </button>
              </section>
            )}
          </motion.div>
        </main>
      </div>
      <AnimatePresence>
        {news.length > 0 && !adding && (
          <motion.div
            key="news"
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
          >
            {[...new Set(news.flatMap((f) => f.sources))]
              .slice(0, 5)
              .map((s) => (
                <Brand key={s} source={s} />
              ))}
            <b>
              {news.length === 1
                ? t("New export found", "Nouvel export détecté")
                : news.length +
                  t(" new exports found", " nouveaux exports détectés")}
            </b>
            <button
              className="primary"
              onClick={() => {
                hush();
                show(true);
              }}
            >
              {t("See", "Voir")}
            </button>
            <button
              className="icon"
              aria-label={t("Dismiss", "Ignorer")}
              onClick={hush}
            >
              <X />
            </button>
          </motion.div>
        )}
        {adding && (
          <Importer
            key="import"
            demo={demo}
            auto={auto}
            automate={automate}
            know={(l) => l.forEach((f) => told.current.add(f.id))}
            have={new Set(data?.all.days.map((d) => d.source))}
            go={(page) => {
              show(false);
              drop(0);
              change(page);
            }}
            close={() => {
              show(false);
              drop(0);
            }}
            dropped={dropped}
            leave={leave}
            refresh={refresh}
          />
        )}
        {palette && (
          <Palette
            key="palette"
            demo={demo}
            close={() => find(false)}
            open={open}
            all={(q) => change("search", { q })}
            commands={[
              ...nav.map(([id, Icon, label]) => ({
                icon: <Icon />,
                label,
                run: () => change(id),
              })),
              {
                icon: <Upload />,
                label: t("Import data", "Importer"),
                run: () => show(true),
              },
              {
                icon: dark ? <Sun /> : <Moon />,
                label: dark
                  ? t("Light mode", "Mode clair")
                  : t("Dark mode", "Mode sombre"),
                run: toggle,
              },
            ]}
          />
        )}
        {over && (
          <motion.div
            key="over"
            className="dropLayer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
              <Upload />
              <h2>{t("Drop to import", "Déposez pour importer")}</h2>
            </motion.div>
          </motion.div>
        )}
        {row && (
          <Context
            key="context"
            r={row}
            demo={demo}
            close={() => open(undefined)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);

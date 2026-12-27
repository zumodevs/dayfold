import { useEffect, useRef, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  FolderSearch,
  LoaderCircle,
  RotateCw,
  Upload,
} from "lucide-react";
import { Count } from "./charts";
import { sheets } from "./chrome";
import {
  desktop,
  discover,
  fresh,
  people,
  scan as secrets,
  sources,
  type Found,
  type Source,
} from "./model";
import { platforms } from "./platforms";
import { Brand, errorText, Modal, useText } from "./ui";
type Progress = {
  bytes: number;
  total: number;
  added: number;
  duplicates: number;
  skipped: number;
  counts: Partial<Record<Source, number>>;
  first: string;
  last: string;
};
type Step = { folder: string; files: number; item: Found | null };
type Phase = "idle" | "scan" | "ready" | "import" | "report";
const nothing: Progress = {
  bytes: 0,
  total: 0,
  added: 0,
  duplicates: 0,
  skipped: 0,
  counts: {},
  first: "",
  last: "",
};
function join(a: Progress, b: Progress): Progress {
  const counts = { ...a.counts };
  for (const [s, n] of Object.entries(b.counts) as [Source, number][])
    counts[s] = (counts[s] ?? 0) + n;
  return {
    ...b,
    added: a.added + b.added,
    duplicates: a.duplicates + b.duplicates,
    skipped: a.skipped + b.skipped,
    counts,
    first: [a.first, b.first].filter(Boolean).sort()[0] ?? "",
    last: [a.last, b.last].sort()[1],
  };
}
/** The logo at work: its sheets lift in turn while something is read. */
function Sheets({ busy }: { busy: boolean }) {
  return (
    <svg className="sheetsIcon" viewBox="0 0 64 64" aria-hidden>
      {sheets.map((d, i) => (
        <motion.path
          key={d}
          d={d}
          fill={["#ffbd96", "#ff9358", "#f4551c"][i]}
          animate={busy ? { y: [0, (i - 2) * 5 - 2, 0] } : { y: 0 }}
          transition={
            busy
              ? {
                  duration: 1.3,
                  repeat: Infinity,
                  delay: (2 - i) * 0.12,
                  ease: "easeInOut",
                }
              : { type: "spring", stiffness: 200, damping: 18 }
          }
        />
      ))}
    </svg>
  );
}
export function Importer({
  demo,
  auto,
  automate,
  have,
  dropped,
  close,
  leave,
  refresh,
  go,
  know,
}: {
  demo: boolean;
  /** The user agreed to search the usual folders. */
  auto: boolean;
  automate: (on: boolean) => void;
  /** Platforms already in the vault. */
  have: Set<Source>;
  /** Changes each time files are dropped on the window. */
  dropped: number;
  close: () => void;
  leave: () => void;
  refresh: () => void;
  go: (page: "people" | "sensitive" | "overview") => void;
  /** These files were shown, so they need no notice later. */
  know: (list: Found[]) => void;
}) {
  const { t, number, date, lang } = useText(),
    live = desktop && !demo;
  const [phase, set] = useState<Phase>("idle"),
    [at, visit] = useState<{ folder: string; files: number }>(),
    [found, list] = useState<Found[]>([]),
    [off, choose] = useState<number[]>([]),
    [problems, note] = useState<Record<number, string>>({}),
    [current, take] = useState<number>(),
    [sum, total] = useState(nothing),
    [p, update] = useState<Progress>(),
    [notice, say] = useState(""),
    [closest, meet] = useState<string>(),
    [risks, warn] = useState<number>(),
    [source, pick] = useState<Source>();
  const alive = useRef(true),
    working = useRef(false);
  useEffect(() => {
    if (!live) return;
    alive.current = true;
    const un = [
      listen<Progress>("progress", (e) => update(e.payload)),
      listen<Step>("discover", ({ payload: { folder, files, item } }) => {
        if (item) list((l) => [item, ...l.filter((f) => f.id !== item.id)]);
        else visit({ folder, files });
      }),
    ];
    if (dropped) run([undefined], true);
    else if (auto) search();
    return () => {
      alive.current = false;
      un.forEach((u) => u.then((fn) => fn()));
    };
  }, []);
  const seen = useRef(dropped);
  useEffect(() => {
    if (dropped === seen.current) return;
    seen.current = dropped;
    if (live && !working.current) run([undefined], true);
  }, [dropped]);
  async function search() {
    set("scan");
    say("");
    list([]);
    choose([]);
    note({});
    try {
      // Known files are answered at once. Leave the result time to appear.
      const [all] = await Promise.all([
        discover(),
        new Promise((done) => setTimeout(done, 900)),
      ]);
      know(all);
      if (alive.current) list(all);
    } catch (e) {
      if (alive.current && e !== "cancelled") say(errorText(e, t));
    }
    if (alive.current) set("ready");
  }
  /** Import recognized files, files waiting after a drop, or one picked by hand. */
  async function run(queue: (Found | undefined)[], drop = false) {
    working.current = true;
    set("import");
    say("");
    pick(undefined);
    let all = nothing,
      files = 0,
      problem = "";
    total(all);
    for (let i = 0; i < queue.length; i++) {
      const f = queue[i];
      update(undefined);
      take(f?.id);
      try {
        const r = await invoke<Progress>("import_file", {
          dropped: drop,
          found: f?.id ?? null,
        });
        all = join(all, r);
        files++;
        total(all);
        if (f)
          list((l) => l.map((x) => (x.id === f.id ? { ...x, done: true } : x)));
      } catch (e) {
        if (e === "dismissed") break;
        problem = errorText(e, t);
        if (f) note((n) => ({ ...n, [f.id]: problem }));
        if (e === "cancelled") break;
      }
      // Dropped files wait in the native side. Take them until none is left.
      if (drop) queue.push(undefined);
    }
    working.current = false;
    update(undefined);
    take(undefined);
    if (files) refresh();
    if (!alive.current) return;
    say(problem);
    if (!files) {
      set(found.length ? "ready" : "idle");
      return;
    }
    set("report");
    meet(undefined);
    warn(undefined);
    people(false).then(
      (l) => alive.current && meet(l[0]?.name ?? ""),
      () => {},
    );
    secrets(false).then(
      (l) => alive.current && warn(l.length),
      () => {},
    );
  }
  const place = (folder: string) => {
    const [root, ...rest] = folder.split("/");
    const names: Record<string, string> = {
      downloads: t("Downloads", "Téléchargements"),
      desktop: t("Desktop", "Bureau"),
      documents: t("Documents", "Documents"),
    };
    return [names[root] ?? root, ...rest].join(" / ");
  };
  const weight = (n: number) =>
    n < 1e6
      ? number(Math.max(1, n / 1e3)) + t(" KB", " Ko")
      : number(n / 1e6, n < 1e7 ? 1 : 0) + t(" MB", " Mo");
  const ready = fresh(found),
    chosen = ready.filter((f) => !off.includes(f.id)),
    counts = p ? join(sum, p).counts : sum.counts,
    done = phase === "report",
    share = p?.total ? p.bytes / p.total : 0,
    reading = found.find((f) => f.id === current);
  const label = {
    idle: demo
      ? t("Bring your apps together", "Réunissez vos applis")
      : t("Find my exports", "Trouver mes exports"),
    scan:
      t("Looking in ", "Analyse de ") +
      place(at?.folder.split("/")[0] ?? "downloads"),
    ready: ready.length
      ? ready.length === 1
        ? t("1 export ready", "1 export prêt")
        : ready.length + t(" exports ready", " exports prêts")
      : t("No new export here", "Aucun nouvel export ici"),
    import: reading?.name ?? t("Reading locally", "Lecture en local"),
    report: t("Added to your archive", "Ajoutés à votre archive"),
  }[phase];
  const detail = {
    idle: demo
      ? t(
          "Pick an app to see how to get its export.",
          "Choisissez une appli pour voir comment obtenir son export.",
        )
      : t(
          "Dayfold looks through Downloads, Desktop and Documents, and opens files just enough to recognize an export. It then checks again each time you come back. You can turn this off in Privacy.",
          "Dayfold parcourt Téléchargements, Bureau et Documents, et ouvre les fichiers juste assez pour reconnaître un export. Il vérifiera ensuite à chaque retour. Vous pouvez l’arrêter dans Confidentialité.",
        ),
    scan: number(at?.files ?? 0) + t(" files checked", " fichiers parcourus"),
    ready: ready.length
      ? t(
          "Untick what you want to leave out.",
          "Décochez ce que vous voulez laisser de côté.",
        )
      : t(
          "Pick an app to see how to get its export, or drop a file anywhere in the window.",
          "Choisissez une appli pour voir comment obtenir son export, ou déposez un fichier n’importe où dans la fenêtre.",
        ),
    import: t("new entries", "nouvelles entrées"),
    report:
      number(sum.duplicates) +
      t(" duplicates · ", " doublons · ") +
      number(sum.skipped) +
      t(" skipped", " ignorés"),
  }[phase];
  const busy = phase === "import";
  return (
    <Modal
      wide
      title={t("Import data", "Importer des données")}
      close={busy ? undefined : close}
    >
      <div className="status" role="status">
        <Sheets busy={busy || phase === "scan"} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase === "scan" ? label : phase}
            initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
            transition={{ duration: 0.18 }}
          >
            <strong className="truncate">
              {done && (
                <>
                  <Count value={sum.added} />{" "}
                </>
              )}
              {done ? label.toLowerCase() : label}
            </strong>
            <small>
              {busy && number(sum.added + (p?.added ?? 0)) + " "}
              {detail}
            </small>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="apps" data-scan={phase === "scan" ? "" : undefined}>
        {sources.map((s, i) => {
          const hits = ready.filter((f) => f.sources.includes(s)).length,
            n = counts[s],
            on = n || hits > 0;
          return (
            <motion.button
              key={s}
              aria-pressed={s === source}
              data-state={on ? "on" : have.has(s) ? "have" : "off"}
              style={
                {
                  "--c": platforms[s].color ?? "var(--ink)",
                  "--x": i % 5,
                  "--y": Math.floor(i / 5),
                } as CSSProperties
              }
              animate={{ scale: on ? [1, 1.09, 1] : 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => pick(s === source ? undefined : s)}
            >
              {busy && reading?.sources.includes(s) && (
                <motion.i
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: share }}
                  transition={{ duration: 0.3 }}
                />
              )}
              <Brand source={s} />
              <span>{s}</span>
              <small>
                {n ? (
                  <span>
                    +<Count value={n} />
                  </span>
                ) : hits ? (
                  hits +
                  (hits > 1 ? t(" files", " fichiers") : t(" file", " fichier"))
                ) : have.has(s) ? (
                  <Check size={12} />
                ) : null}
              </small>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        {source && (
          <motion.div
            key={source}
            className="guide"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <b>
              {t("Get your ", "Obtenir l’export ") + source + t(" export", "")}
            </b>
            <p>
              {platforms[source].guide[lang === "fr" ? 1 : 0]}{" "}
              <code>{platforms[source].file}</code>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
      {phase === "report" ? (
        <div className="facts">
          {sum.first && (
            <div className="rise">
              <small>{t("Period", "Période")}</small>
              <b>
                {[sum.first, sum.last]
                  .map((d) => date(d, { month: "short", year: "numeric" }))
                  .filter((d, i, l) => l.indexOf(d) === i)
                  .join(" → ")}
              </b>
            </div>
          )}
          {closest && (
            <button
              className="rise"
              style={{ "--i": 3 } as CSSProperties}
              onClick={() => go("people")}
            >
              <small>
                {t("You talk most with", "Vous parlez le plus avec")}
              </small>
              <b className="truncate">{closest}</b>
            </button>
          )}
          {risks === undefined ? (
            <div>
              <small>{t("Sensitive data", "Données sensibles")}</small>
              <LoaderCircle size={18} className="animate-spin" />
            </div>
          ) : (
            <button
              className="rise"
              style={{ "--i": 6 } as CSSProperties}
              onClick={() => go("sensitive")}
            >
              <small>{t("Sensitive data", "Données sensibles")}</small>
              <b>
                {risks
                  ? number(risks) +
                    (risks >= 500 ? "+" : "") +
                    t(" to check", " à vérifier")
                  : t("Nothing spotted", "Rien repéré")}
              </b>
            </button>
          )}
        </div>
      ) : (
        found.length > 0 && (
          <div className="finds">
            <AnimatePresence initial={false}>
              {found.map((f) => {
                const usable = !f.done && f.sources.length > 0,
                  on = usable && !off.includes(f.id);
                return (
                  <motion.button
                    layout="position"
                    key={f.id}
                    initial={{ opacity: 0, x: -18 }}
                    animate={{ opacity: f.done || f.html ? 0.6 : 1, x: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    disabled={!usable || busy}
                    aria-pressed={usable ? on : undefined}
                    onClick={() =>
                      choose(
                        on ? [...off, f.id] : off.filter((x) => x !== f.id),
                      )
                    }
                  >
                    <span className="brands">
                      {(f.html ? [f.html] : f.sources).slice(0, 4).map((s) => (
                        <Brand key={s} source={s} />
                      ))}
                    </span>
                    <span className="who">
                      <b className="truncate">{f.name}</b>
                      <small className="truncate">
                        {problems[f.id] ??
                          (f.html
                            ? t(
                                "HTML export. Ask the app again and choose JSON.",
                                "Export HTML. Redemandez-le à l’appli en choisissant JSON.",
                              )
                            : place(f.folder) +
                              " · " +
                              weight(f.size) +
                              " · " +
                              (f.done
                                ? t("Already imported", "Déjà importé")
                                : date(new Date(f.date).toISOString())))}
                      </small>
                    </span>
                    {current === f.id ? (
                      <LoaderCircle size={18} className="animate-spin" />
                    ) : f.done ? (
                      <Check size={18} />
                    ) : (
                      usable && (
                        <span className="tick" data-on={on}>
                          {on && <Check />}
                        </span>
                      )
                    )}
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        )
      )}
      {busy && (
        <progress
          aria-label={t("Import progress", "Progression de l’import")}
          value={p?.bytes ?? 0}
          max={p?.total || 1}
        />
      )}
      {notice && <p role="alert">{notice}</p>}
      <div className="acts">
        {demo ? (
          <>
            <p>
              {t(
                "Imports are disabled in the fictional demo.",
                "Les imports sont désactivés dans la démo fictive.",
              )}
            </p>
            <button className="primary" onClick={leave}>
              {desktop
                ? t("Exit demo", "Quitter la démo")
                : t("Get the desktop app", "Obtenir l’application")}
            </button>
          </>
        ) : busy || phase === "scan" ? (
          <button className="outline" onClick={() => invoke("cancel")}>
            {t("Cancel", "Annuler")}
          </button>
        ) : done ? (
          <>
            <button className="primary" onClick={() => go("overview")}>
              {t("Open my archive", "Voir mon archive")}
              <ArrowRight size={16} />
            </button>
            <button className="outline" onClick={() => set("ready")}>
              {t("Import more", "Importer autre chose")}
            </button>
          </>
        ) : (
          <>
            {phase === "idle" ? (
              <button
                className="primary"
                onClick={() => {
                  automate(true);
                  search();
                }}
              >
                <FolderSearch size={17} />
                {t("Search this computer", "Analyser cet ordinateur")}
              </button>
            ) : chosen.length ? (
              <button className="primary" onClick={() => run([...chosen])}>
                <Upload size={16} />
                {t("Import ", "Importer ") +
                  (chosen.length === 1
                    ? t("1 export", "1 export")
                    : chosen.length + t(" exports", " exports"))}
              </button>
            ) : null}
            {phase === "ready" && (
              <button className="outline" onClick={search}>
                <RotateCw size={15} />
                {t("Search again", "Relancer")}
              </button>
            )}
            <button className="outline" onClick={() => run([undefined])}>
              {t("Choose a file", "Choisir un fichier")}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

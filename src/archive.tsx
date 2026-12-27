import { useEffect, useState, type CSSProperties } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Download,
  Search,
  X,
} from "lucide-react";
import {
  dates,
  empty,
  metrics,
  search,
  sources,
  totals,
  type Entry,
  type Metric,
  type Query,
  type Result,
  type Source,
  type Summary,
} from "./model";
import { Figures, Platforms, Rhythm, River } from "./charts";
import { Brand, Busy, errorText, Modal, Row, toTop, useText } from "./ui";
type Common = { demo: boolean; open: (r: Entry) => void };
function usePage(demo: boolean, q: Query, anchor = 0) {
  const { t } = useText();
  const [data, set] = useState<Result>(),
    [error, fail] = useState("");
  useEffect(() => {
    let alive = true;
    set(undefined);
    fail("");
    const timer = setTimeout(
      () =>
        search(demo, q, anchor)
          .then((r) => {
            if (alive) set(r);
          })
          .catch((e) => {
            if (alive) fail(String(e));
          }),
      q.q ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      alive = false;
    };
  }, [demo, JSON.stringify(q), anchor]);
  return {
    data,
    status: error ? (
      <p role="alert">{errorText(error, t)}</p>
    ) : !data ? (
      <Busy />
    ) : !data.rows.length ? (
      <p className="blank">{t("No matching entries", "Aucun résultat")}</p>
    ) : null,
  };
}
function Pager({
  data,
  change,
}: {
  data: Result;
  change: (page: number) => void;
}) {
  const { t } = useText();
  return data.page || data.more ? (
    <footer className="pager">
      <button
        className="outline"
        disabled={!data.page}
        onClick={() => change(data.page - 1)}
      >
        <ArrowLeft size={16} />
        {t("Previous", "Précédent")}
      </button>
      <span>Page {data.page + 1}</span>
      <button
        className="outline"
        disabled={!data.more}
        onClick={() => change(data.page + 1)}
      >
        {t("Next", "Suivant")}
        <ArrowRight size={16} />
      </button>
    </footer>
  ) : null;
}
export function Archive({
  q,
  set,
  demo,
  open,
  timeline,
}: { q: Query; set: (q: Query) => void; timeline: boolean } & Common) {
  const { t, date, number } = useText(),
    { data, status } = usePage(demo, q),
    [notice, say] = useState("");
  async function save() {
    try {
      const n = await invoke<number>("export", { query: q });
      say(
        number(n) +
          t(
            " rows saved. The CSV is not encrypted.",
            " lignes enregistrées. Le CSV n’est pas chiffré.",
          ),
      );
    } catch (e) {
      if (e !== "dismissed") say(errorText(e, t));
    }
  }
  useEffect(() => say(""), [JSON.stringify(q)]);
  const apply = (fields: Partial<Query>) => set({ ...q, page: 0, ...fields });
  return (
    <section className="list">
      <div className="filters">
        <label className="query">
          <Search size={18} />
          <input
            autoFocus={!timeline}
            maxLength={256}
            placeholder={t(
              "Search messages, titles, people, links…",
              "Chercher un message, titre, contact, lien…",
            )}
            value={q.q}
            onChange={(e) => apply({ q: e.target.value })}
          />
          {q.q && (
            <button
              aria-label={t("Clear", "Effacer")}
              onClick={() => apply({ q: "" })}
            >
              <X size={16} />
            </button>
          )}
        </label>
        <select
          aria-label={t("Platform", "Plateforme")}
          value={q.source}
          onChange={(e) => apply({ source: e.target.value })}
        >
          <option value="">
            {t("All platforms", "Toutes les plateformes")}
          </option>
          {sources.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label={t("Type", "Type")}
          value={q.kind}
          onChange={(e) => apply({ kind: e.target.value })}
        >
          <option value="">{t("All types", "Tous les types")}</option>
          <option value="message">Messages</option>
          <option value="play">{t("Plays", "Écoutes")}</option>
          <option value="watch">{t("Videos", "Vidéos")}</option>
          <option value="post">
            {t("Posts and comments", "Posts et commentaires")}
          </option>
          <option value="file">{t("Attachments", "Pièces jointes")}</option>
          <option value="link">{t("Links", "Liens")}</option>
        </select>
        <label>
          {t("From", "Du")}
          <input
            type="date"
            value={q.from}
            max={q.to}
            onChange={(e) => apply({ from: e.target.value })}
          />
        </label>
        <label>
          {t("To", "Au")}
          <input
            type="date"
            value={q.to}
            min={q.from}
            onChange={(e) => apply({ to: e.target.value })}
          />
        </label>
        <button className="textBtn" onClick={() => set(empty)}>
          {t("Reset", "Réinitialiser")}
        </button>
        {q.person && (
          <button className="chip" onClick={() => apply({ person: "" })}>
            {q.person}
            <X size={14} />
          </button>
        )}
        {!demo && data && data.rows.length > 0 && (
          <button className="outline ml-auto" onClick={save}>
            <Download size={15} />
            {t("Export CSV", "Exporter en CSV")}
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {status}
      {data?.rows.map((r, i) => (
        <div key={r.id}>
          {timeline &&
            data.rows[i - 1]?.date.slice(0, 10) !== r.date.slice(0, 10) && (
              <h3 className="day">{date(r.date, { dateStyle: "full" })}</h3>
            )}
          <Row row={r} open={open} i={i} time={timeline} />
        </div>
      ))}
      {data && (
        <Pager
          data={data}
          change={(page) => {
            apply({ page });
            toTop();
          }}
        />
      )}
    </section>
  );
}
export function Context({
  r,
  demo,
  close,
}: {
  r: Entry;
  demo: boolean;
  close: () => void;
}) {
  const { t, date, number } = useText(),
    [page, set] = useState<number>();
  const { data, status } = usePage(
    demo,
    { ...empty, source: r.source, thread: r.thread, page: page ?? 0 },
    page === undefined ? r.id : 0,
  );
  useEffect(() => {
    if (data)
      document
        .querySelector(page === undefined ? "[data-selected=true]" : ".record")
        ?.scrollIntoView({ block: page === undefined ? "center" : "start" });
  }, [data]);
  return (
    <Modal title={t("Archive context", "Contexte archivé")} close={close}>
      <div className="flex items-center gap-3">
        <Brand source={r.source} />
        <strong>
          {r.kind === "play" || r.kind === "watch"
            ? r.author || r.title
            : r.title || r.source}
        </strong>
      </div>
      <div className="records">
        {status}
        {data?.rows.map((m) => (
          <article key={m.id} className="record" data-selected={m.id === r.id}>
            <small>
              {date(m.date, { dateStyle: "medium", timeStyle: "short" })} UTC
            </small>
            <h3>
              {m.kind === "play" || m.kind === "watch"
                ? m.title
                : m.source === "Discord" ||
                    m.kind === "post" ||
                    m.author === "user" ||
                    (m.person && m.author && m.author !== m.person)
                  ? t("You", "Vous")
                  : m.author === "assistant"
                    ? m.source
                    : m.author || m.source}
            </h3>
            {m.ms !== null && <p>{number(m.ms / 1000, 1)} s</p>}
            {m.body && <p>{m.body}</p>}
            {m.attachments && <p>📎 {m.attachments}</p>}
          </article>
        ))}
      </div>
      {data && <Pager data={data} change={set} />}
    </Modal>
  );
}
export function Dashboard({
  demo,
  s,
  year,
  previous,
  open,
  go,
}: {
  s: Summary;
  year: string;
  previous?: Summary;
  go: (opts: Partial<Query>) => void;
} & Common) {
  const { t, date, number } = useText();
  const { data, status } = usePage(demo, { ...empty, ...dates(year) });
  const [wanted, set] = useState<Metric>("message"),
    [lit, light] = useState<Source | null>(null);
  const values = totals(s).values;
  const metric =
    values[wanted] !== null
      ? wanted
      : (metrics.find((m) => values[m] !== null) ?? "message");
  const kind =
    metric === "thread" ? "message" : metric === "hours" ? "play" : metric;
  const first = s.first;
  const ranks = [
    [t("Top artists & shows", "Artistes et podcasts"), s.artists, "play"],
    [t("Most watched", "Les plus regardés"), s.channels, "watch"],
  ] as const;
  return (
    <>
      <div className="lead">
        <Figures
          s={s}
          previous={previous}
          year={year}
          metric={metric}
          set={set}
        />
        <River
          s={s}
          previous={previous}
          year={year}
          metric={metric}
          lit={lit}
          pick={(from, to) => go({ from, to, kind })}
        />
      </div>
      <div className="split">
        <Platforms
          s={s}
          year={year}
          light={light}
          pick={(source) => go({ ...dates(year), source })}
        />
        <div className="sideStack">
          <Rhythm s={s} />
          {first && (
            <button className="memory" onClick={() => open(first)}>
              <span>
                {t("Your first moment of ", "Premier souvenir de ") + year}
              </span>
              <strong>{first.body || first.title || first.source}</strong>
              <small>
                <Brand source={first.source} />
                {date(first.date, { month: "long", day: "numeric" })}
                <ArrowUpRight size={18} />
              </small>
            </button>
          )}
        </div>
      </div>
      <div className="split">
        <section className="recent">
          <div className="flex items-center justify-between">
            <h2>{t("Recent activity", "Activité récente")}</h2>
            <button className="textBtn" onClick={() => go(dates(year))}>
              {t("View all", "Tout voir")}
              <ArrowUpRight size={15} />
            </button>
          </div>
          {status}
          {data?.rows.slice(0, 6).map((r, i) => (
            <Row key={r.id} row={r} open={open} i={i} />
          ))}
        </section>
        <div className="sideStack">
          {ranks.map(
            ([title, rows, kind]) =>
              rows.length > 0 && (
                <section key={kind}>
                  <h2>{title}</h2>
                  <ol className="ranks">
                    {rows.map((r) => (
                      <li key={r.name}>
                        <button
                          style={
                            {
                              "--w": (r.n / rows[0].n) * 100 + "%",
                            } as CSSProperties
                          }
                          onClick={() =>
                            go({ ...dates(year), kind, q: r.name })
                          }
                        >
                          <span className="truncate">{r.name}</span>
                          <b>{number(r.n)}</b>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ),
          )}
        </div>
      </div>
    </>
  );
}

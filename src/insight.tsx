import { useEffect, useState, type CSSProperties } from "react";
import { CreditCard, KeyRound, Landmark, LockKeyhole } from "lucide-react";
import {
  people,
  scan,
  type Entry,
  type Finding,
  type Person,
  type Query,
} from "./model";
import { Brand, Busy, errorText, Tabs, useText } from "./ui";
function useLoad<T>(load: () => Promise<T>) {
  const [data, set] = useState<T>(),
    [error, fail] = useState("");
  useEffect(() => {
    let alive = true;
    load()
      .then((d) => alive && set(d))
      .catch((e) => alive && fail(String(e)));
    return () => {
      alive = false;
    };
  }, []);
  return { data, error };
}
const DAY = 86400000;
export function People({
  demo,
  go,
}: {
  demo: boolean;
  go: (q: Partial<Query>) => void;
}) {
  const { t, date, number, lang } = useText();
  const { data, error } = useLoad(() => people(demo)),
    [tab, set] = useState<"close" | "lost">("close"),
    [count, more] = useState(30);
  if (error) return <p role="alert">{errorText(error, t)}</p>;
  if (!data) return <Busy />;
  if (!data.length)
    return (
      <p className="blank">
        {t(
          "Import direct messages from Discord, WhatsApp, Instagram, Messenger, Telegram, Snapchat or TikTok to see people here.",
          "Importez des messages privés de Discord, WhatsApp, Instagram, Messenger, Telegram, Snapchat ou TikTok pour voir vos contacts ici.",
        )}
      </p>
    );
  // Exports are snapshots, so silence is measured from the newest record.
  const latest = data.reduce((d, p) => (p.last > d ? p.last : d), ""),
    oldest = data.reduce((d, p) => (p.first < d ? p.first : d), latest);
  const silence = (p: Person) =>
    Math.round((Date.parse(latest) - Date.parse(p.last)) / DAY);
  const lost = data.filter((p) => p.n >= 20 && silence(p) >= 180);
  const list = tab === "close" ? data : lost;
  const ago = (days: number) => {
    const f = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    return days < 31
      ? f.format(-days, "day")
      : days < 365
        ? f.format(-Math.round(days / 30.4), "month")
        : f.format(-Math.round((days / 365) * 10) / 10, "year");
  };
  const month = (iso: string) => +iso.slice(0, 4) * 12 + +iso.slice(5, 7) - 1;
  const span = month(latest) - month(oldest) + 1;
  return (
    <>
      <Tabs
        id="people"
        label={t("View", "Affichage")}
        value={tab}
        set={set}
        items={[
          { id: "close", text: t("Closest", "Les plus proches") },
          {
            id: "lost",
            text: t("Lost touch", "Perdus de vue") + " · " + lost.length,
          },
        ]}
      />
      <div className="table people" key={tab}>
        {list.slice(0, count).map((p, i) => {
          const high = Math.max(...p.months.map((m) => m[1]));
          return (
            <button
              key={p.name}
              className="line rise"
              style={{ "--i": Math.min(i, 14) } as CSSProperties}
              onClick={() => go({ person: p.name })}
            >
              <span className="who">
                <b className="truncate">{p.name}</b>
                <small>
                  {p.sources.map((s) => (
                    <Brand key={s} source={s} />
                  ))}
                  {number(p.n)} {t("messages", "messages")}
                </small>
              </span>
              <svg
                className="life"
                viewBox={`0 0 ${span} 10`}
                preserveAspectRatio="none"
                aria-hidden
              >
                {p.months.map(([m, n]) => {
                  const h = Math.max(0.8, Math.sqrt(n / high) * 10);
                  return (
                    <rect
                      key={m}
                      x={month(m) - month(oldest) + 0.12}
                      width=".76"
                      y={10 - h}
                      height={h}
                    />
                  );
                })}
              </svg>
              <span className="when">
                <b>{ago(silence(p))}</b>
                <small>
                  {t("since ", "depuis ")}
                  {date(p.first, { month: "short", year: "numeric" })}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      {!list.length && (
        <p className="blank">
          {t(
            "Nobody here. Every regular contact wrote in the last six months of your archive.",
            "Personne ici. Tous vos contacts réguliers ont écrit dans les six derniers mois de votre archive.",
          )}
        </p>
      )}
      {list.length > count && (
        <button className="outline self-start" onClick={() => more(count + 30)}>
          {t("Show more", "Afficher plus")}
        </button>
      )}
      <p className="note">
        {t(
          "Direct chats only. The last contact is counted from the newest message in your archive.",
          "Discussions privées uniquement. Le dernier contact est compté depuis le message le plus récent de votre archive.",
        )}
      </p>
    </>
  );
}
const icons = {
  password: LockKeyhole,
  card: CreditCard,
  iban: Landmark,
  key: KeyRound,
};
export function Sensitive({
  demo,
  open,
}: {
  demo: boolean;
  open: (r: Entry) => void;
}) {
  const { t, date } = useText();
  const { data, error } = useLoad(() => scan(demo)),
    [tab, set] = useState<Finding["kind"] | "all">("all");
  const names = {
    password: t("Passwords and codes", "Mots de passe et codes"),
    card: t("Bank cards", "Cartes bancaires"),
    iban: t("Bank accounts", "IBAN"),
    key: t("Access keys", "Clés d’accès"),
  };
  if (error) return <p role="alert">{errorText(error, t)}</p>;
  if (!data) return <Busy />;
  const kinds = (Object.keys(icons) as Finding["kind"][]).filter((k) =>
    data.some((f) => f.kind === k),
  );
  const list = data.filter((f) => tab === "all" || f.kind === tab);
  return (
    <>
      <p className="lede">
        {data.length
          ? t(
              "These messages may contain a secret, and a copy still sits on the original platform. Open one, delete it over there, then change the password or key.",
              "Ces messages contiennent peut-être un secret, et une copie existe toujours sur la plateforme d’origine. Ouvrez-les, supprimez-les là-bas, puis changez le mot de passe ou la clé.",
            )
          : t(
              "No card, IBAN, password or access key was recognized in your messages. The check looks for common patterns and can miss some.",
              "Aucune carte, IBAN, mot de passe ou clé d’accès reconnu dans vos messages. Le contrôle cherche des formes courantes et peut en manquer.",
            )}
      </p>
      {data.length > 0 && (
        <Tabs
          id="secrets"
          label={t("Type", "Type")}
          value={tab}
          set={set}
          items={[
            { id: "all", text: t("All", "Tout") + " · " + data.length },
            ...kinds.map((k) => ({
              id: k,
              text: names[k] + " · " + data.filter((f) => f.kind === k).length,
            })),
          ]}
        />
      )}
      <div className="table" key={tab}>
        {list.map((f, i) => {
          const Icon = icons[f.kind];
          return (
            <button
              className="line rise"
              style={{ "--i": Math.min(i, 14) } as CSSProperties}
              key={f.entry.id}
              onClick={() => open(f.entry)}
            >
              <Icon />
              <span className="who">
                <b>{names[f.kind]}</b>
                <small>
                  <Brand source={f.entry.source} />
                  <span className="truncate">
                    {f.entry.title || f.entry.source}
                  </span>
                </small>
              </span>
              <code>{f.hint}</code>
              <small className="when">{date(f.entry.date)}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

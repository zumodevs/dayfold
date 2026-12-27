import { useEffect, useId, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CornerDownLeft, Search } from "lucide-react";
import { empty, search, type Entry } from "./model";
import { Brand, Overlay, useText } from "./ui";
export type Command = { icon: ReactNode; label: string; run: () => void };
/** One field for everything: every imported platform, plus the app itself. */
export function Palette({
  demo,
  commands,
  close,
  open,
  all,
}: {
  demo: boolean;
  commands: Command[];
  close: () => void;
  open: (r: Entry) => void;
  all: (q: string) => void;
}) {
  const { t, date } = useText(),
    id = useId();
  const [q, type] = useState(""),
    [found, set] = useState<{ q: string; rows: Entry[] }>({ q: "", rows: [] }),
    [at, move] = useState(0);
  const text = q.trim();
  useEffect(() => {
    if (!text) return;
    let alive = true;
    const timer = setTimeout(
      () =>
        search(demo, { ...empty, q: text })
          .then((r) => {
            if (!alive) return;
            // Repeated messages would fill the list. Keep the newest of each.
            const seen = new Set<string>();
            const rows = r.rows.filter((e) => {
              const key = e.source + "\n" + e.title + "\n" + e.body;
              return !seen.has(key) && seen.add(key);
            });
            set({ q: text, rows: rows.slice(0, 7) });
          })
          .catch(() => {
            if (alive) set({ q: text, rows: [] });
          }),
      110,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [text, demo]);
  const plain = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const actions = commands.filter(
    (c) => !text || plain(c.label).includes(plain(text)),
  );
  const items: { key: string; view: ReactNode; run: () => void }[] = [
    ...(text ? found.rows : []).map((r) => ({
      key: "r" + r.id,
      view: (
        <>
          <Brand source={r.source} />
          <span className="grow min-w-0 truncate">
            <b>{r.title || r.source}</b>
            <span className="subtle">
              {r.kind === "play" ? r.author : r.body || r.attachments}
            </span>
          </span>
          <small>{date(r.date, { month: "short", year: "numeric" })}</small>
        </>
      ),
      run: () => open(r),
    })),
    ...(text && found.rows.length
      ? [
          {
            key: "all",
            view: (
              <>
                <Search />
                <span className="grow">
                  {t("All results for ", "Tous les résultats pour ")}
                  <b>{text}</b>
                </span>
                <ArrowRight />
              </>
            ),
            run: () => all(text),
          },
        ]
      : []),
    ...actions.map((c) => ({
      key: c.label,
      view: (
        <>
          {c.icon}
          <span className="grow">{c.label}</span>
        </>
      ),
      run: c.run,
    })),
  ];
  const index = Math.min(at, Math.max(0, items.length - 1));
  useEffect(() => {
    document.getElementById(id + index)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  const go = (i: number) => {
    const item = items[i];
    if (!item) return;
    close();
    item.run();
  };
  return (
    <Overlay
      title={t("Search everything", "Tout rechercher")}
      close={close}
      className="paletteLayer"
    >
      <motion.div
        className="palette"
        layout
        initial={{ y: -110, scaleX: 0.62, scaleY: 0.5, filter: "blur(10px)" }}
        animate={{ y: 0, scaleX: 1, scaleY: 1, filter: "blur(0px)" }}
        exit={{ y: -60, scaleX: 0.8, scaleY: 0.7, filter: "blur(8px)" }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
      >
        <label>
          <Search />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={id}
            aria-activedescendant={items.length ? id + index : undefined}
            maxLength={256}
            value={q}
            placeholder={t(
              "Search all your apps…",
              "Chercher dans toutes vos applis…",
            )}
            onChange={(e) => {
              type(e.target.value);
              move(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const d = e.key === "ArrowDown" ? 1 : -1;
                move((index + d + items.length) % Math.max(1, items.length));
              }
              if (e.key === "Enter" && !e.nativeEvent.isComposing) go(index);
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <div className="hits" role="listbox" id={id}>
          {items.map((item, i) => (
            <button
              key={item.key}
              id={id + i}
              role="option"
              tabIndex={-1}
              aria-selected={i === index}
              onMouseMove={(e) => {
                // The list also moves under a mouse that stays still.
                if (i !== index && (e.movementX || e.movementY)) move(i);
              }}
              onClick={() => go(i)}
            >
              {i === index && (
                <motion.i
                  layoutId="hit"
                  transition={{ type: "spring", stiffness: 620, damping: 44 }}
                />
              )}
              {item.view}
              {i === index && <CornerDownLeft className="enter" />}
            </button>
          ))}
          {!items.length && found.q === text && (
            <p>{t("No matching entries", "Aucun résultat")}</p>
          )}
        </div>
      </motion.div>
    </Overlay>
  );
}

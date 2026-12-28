import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { motion, useIsPresent } from "framer-motion";
import { platforms } from "./platforms";
import { ChevronRight, X, LoaderCircle, Paperclip } from "lucide-react";
import { sheets, WindowControls } from "./chrome";
import type { Entry, Metric, Source } from "./model";
export type Lang = "en" | "fr";
export const Locale = createContext<Lang>("en");
/** True when animations are off. Signs of work in progress keep moving. */
export const Still = createContext(false);
export const useStill = () => useContext(Still);
export function useText() {
  const lang = useContext(Locale);
  const t = (en: string, fr: string) => (lang === "fr" ? fr : en);
  const number = (n: number, decimals = 0) =>
    n.toLocaleString(lang, { maximumFractionDigits: decimals });
  const date = (
    iso: string,
    opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
  ) => new Date(iso).toLocaleString(lang, { ...opts, timeZone: "UTC" });
  const metric: Record<Metric, string> = {
    message: t("Messages", "Messages"),
    thread: t("Conversations", "Conversations"),
    play: t("Plays", "Écoutes"),
    hours: t("Hours listened", "Heures d’écoute"),
    watch: t("Videos watched", "Vidéos vues"),
    post: t("Posts and comments", "Posts et commentaires"),
  };
  return { lang, t, number, date, metric };
}
export function Brand({ source }: { source: Source }) {
  const p = platforms[source];
  return (
    <span
      className="brand"
      style={{ color: p.color ?? "var(--ink)" }}
      aria-label={source}
      role="img"
    >
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d={p.path} />
      </svg>
    </span>
  );
}
/** Tabs with a marker that slides to the selected one. */
export function Tabs<T extends string>({
  id,
  label,
  value,
  items,
  set,
}: {
  id: string;
  label: string;
  value: T;
  items: { id: T; text: ReactNode }[];
  set: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map((i) => (
        <button
          key={i.id}
          aria-pressed={i.id === value}
          onClick={() => set(i.id)}
        >
          {i.id === value && (
            <motion.i
              layoutId={id}
              transition={{ type: "spring", stiffness: 440, damping: 36 }}
            />
          )}
          <span>{i.text}</span>
        </button>
      ))}
    </div>
  );
}
/** `fly` makes the large mark of the first screen land here. */
export function Logo({ fly }: { fly?: boolean }) {
  return (
    <div className="logo flex items-center">
      <motion.img
        layoutId={fly ? "mark" : undefined}
        transition={{ type: "spring", stiffness: 130, damping: 20 }}
        width="22"
        height="22"
        src="./icon.svg"
        alt=""
      />
      Dayfold
    </div>
  );
}
/** The logo at work: its sheets lift in turn while something is read. */
export function Sheets({ busy }: { busy: boolean }) {
  return (
    <svg
      className={"sheetsIcon" + (busy ? " work" : "")}
      viewBox="0 0 64 64"
      aria-hidden
    >
      {sheets.map((d, i) => (
        <path key={d} d={d} fill={["#ffbd96", "#ff9358", "#f4551c"][i]} />
      ))}
    </svg>
  );
}
export const Spin = () => (
  <LoaderCircle size={17} className="animate-spin work" />
);
function Waiting() {
  const { t } = useText(),
    [long, set] = useState(false);
  useEffect(() => {
    const timer = setTimeout(set, 2500, true);
    return () => clearTimeout(timer);
  }, []);
  return long
    ? t(
        "Large archive, still reading…",
        "Grosse archive, lecture toujours en cours…",
      )
    : t("Loading…", "Chargement…");
}
export function Busy() {
  return (
    <div className="busy" role="status">
      <Sheets busy />
      <Waiting />
    </div>
  );
}
/** The shape of the overview while its figures arrive. */
export function Skeleton() {
  return (
    <div className="skeleton" role="status">
      <p>
        <Sheets busy />
        <Waiting />
      </p>
      <div className="work" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <i key={i} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <div className="work" aria-hidden>
        {Array.from({ length: 64 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--i": i,
                "--h":
                  0.3 + 0.5 * Math.abs(Math.sin(i * 0.31) * Math.cos(i * 1.7)),
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
/** Without a value, the bar shows that work goes on without a known end. */
export function Bar({ label, value }: { label: string; value?: number }) {
  return (
    <div
      className="track work"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value === undefined ? undefined : Math.round(value * 100)}
    >
      <i style={{ width: value === undefined ? "100%" : value * 100 + "%" }} />
    </div>
  );
}
/** Full-window layer. It covers the window, so it carries its own controls. */
export function Overlay({
  title,
  children,
  close,
  className = "",
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    present = useIsPresent();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (present) return;
    // Release focus and input at once. Only the fade out remains on screen.
    const d = ref.current!;
    d.close();
    d.setAttribute("open", "");
  }, [present]);
  return (
    <motion.dialog
      ref={ref}
      className={className}
      aria-label={title}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onCancel={(e) => {
        e.preventDefault();
        close?.();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close?.();
      }}
    >
      <div className="modalStrip" data-tauri-drag-region>
        <WindowControls />
      </div>
      {children}
    </motion.dialog>
  );
}
export function Modal({
  title,
  children,
  close,
  wide,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  wide?: boolean;
}) {
  const { t } = useText();
  return (
    <Overlay title={title} close={close}>
      <motion.div
        className={"modalInside" + (wide ? " wide" : "")}
        initial={{ y: 34, scale: 0.95, filter: "blur(6px)" }}
        animate={{ y: 0, scale: 1, filter: "blur(0px)" }}
        exit={{ y: 12, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 340, damping: 30 }}
      >
        <div className="flex items-center justify-between">
          <h2>{title}</h2>
          {close && (
            <button
              className="icon"
              aria-label={t("Close", "Fermer")}
              onClick={close}
            >
              <X />
            </button>
          )}
        </div>
        {children}
      </motion.div>
    </Overlay>
  );
}
export const toTop = () => document.querySelector(".sheet")?.scrollTo(0, 0);
export function Row({
  row: r,
  open,
  i = 0,
  time,
}: {
  row: Entry;
  open: (r: Entry) => void;
  i?: number;
  time?: boolean;
}) {
  const { date } = useText();
  return (
    <button
      className="event rise"
      style={{ "--i": Math.min(i, 12) } as CSSProperties}
      onClick={() => open(r)}
    >
      <Brand source={r.source} />
      <span className="grow min-w-0">
        <strong className="truncate block">{r.title || r.source}</strong>
        <span className="truncate block subtle">
          {r.kind === "play" || r.kind === "watch"
            ? r.author || r.body
            : r.body || r.attachments}
        </span>
      </span>
      {r.attachments && <Paperclip size={14} />}
      <span className="stamp">
        {date(
          r.date,
          time
            ? { timeStyle: "short" }
            : { month: "short", day: "numeric", year: "numeric" },
        )}
      </span>
      <ChevronRight size={16} />
    </button>
  );
}
export function errorText(code: unknown, t: ReturnType<typeof useText>["t"]) {
  switch (code) {
    case "key":
      return t(
        "Could not open this vault. Check the passphrase and the database file.",
        "Ouverture impossible. Vérifiez la phrase secrète et le fichier de la base.",
      );
    case "limit":
      return t(
        "A size or compression limit was exceeded. Try a smaller export.",
        "Limite de taille ou de compression dépassée. Essayez un export plus petit.",
      );
    case "archive":
      return t(
        "Invalid, encrypted or unsafe ZIP. No changes were saved.",
        "ZIP invalide, chiffré ou dangereux. Aucun changement enregistré.",
      );
    case "format":
    case "empty":
      return t(
        "No compatible data or invalid format. Keep the original file names and check the guide.",
        "Format invalide ou contenu incompatible. Conservez les noms d’origine et consultez le guide.",
      );
    case "cancelled":
      return t(
        "Import cancelled. All changes rolled back.",
        "Import annulé. Aucune modification enregistrée.",
      );
    case "file":
      return t(
        "Could not access the file. Check its location and permissions.",
        "Fichier inaccessible. Vérifiez son emplacement et ses permissions.",
      );
    default:
      return t(
        "Could not complete the operation. Check free disk space and try again.",
        "Opération impossible. Vérifiez l’espace disque et réessayez.",
      );
  }
}

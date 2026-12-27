import { invoke, isTauri } from "@tauri-apps/api/core";
export const desktop = isTauri();
export const sources = [
  "Discord",
  "WhatsApp",
  "Instagram",
  "Messenger",
  "Telegram",
  "Snapchat",
  "ChatGPT",
  "Claude",
  "Gemini",
  "Spotify",
  "YouTube",
  "Netflix",
  "TikTok",
  "Reddit",
  "X",
] as const;
export type Source = (typeof sources)[number];
export type Kind = "message" | "play" | "watch" | "post";
export type Entry = {
  id: number;
  source: Source;
  kind: Kind;
  thread: string;
  title: string;
  author: string;
  person: string;
  body: string;
  attachments: string;
  date: string;
  ms: number | null;
};
export type Day = {
  day: string;
  source: Source;
  kind: Kind;
  n: number;
  ms: number | null;
  threads: number;
};
export type Rank = { name: string; n: number };
export type Summary = {
  years: string[];
  days: Day[];
  hours: [weekday: number, hour: number, n: number][];
  threads: number;
  artists: Rank[];
  channels: Rank[];
  first: Entry | null;
};
export type Person = {
  name: string;
  n: number;
  theirs: number;
  first: string;
  last: string;
  sources: Source[];
  months: [string, number][];
};
export type Finding = {
  kind: "card" | "iban" | "password" | "key";
  hint: string;
  entry: Entry;
};
export type Query = {
  q: string;
  from: string;
  to: string;
  source: string;
  kind: string;
  thread: string;
  person: string;
  page: number;
};
export const empty: Query = {
  q: "",
  from: "",
  to: "",
  source: "",
  kind: "",
  thread: "",
  person: "",
  page: 0,
};
export const size = 30;
export type Result = { rows: Entry[]; page: number; more: boolean };

/** Figures shown across the app, in display order. */
export const metrics = [
  "message",
  "thread",
  "play",
  "hours",
  "watch",
  "post",
] as const;
export type Metric = (typeof metrics)[number];
/** Contribution of one daily row to a metric. */
export function amount(d: Day, m: Metric) {
  if (m === "thread") return d.threads;
  if (m === "hours") return d.kind === "play" ? (d.ms ?? 0) / 3600000 : 0;
  return d.kind === m ? d.n : 0;
}
export function totals(s: Summary) {
  const sum = (m: Metric) => s.days.reduce((n, d) => n + amount(d, m), 0);
  const counts = Object.fromEntries(sources.map((p) => [p, 0])) as Record<
    Source,
    number
  >;
  for (const d of s.days) counts[d.source] += d.n;
  return {
    counts,
    all: s.days.reduce((n, d) => n + d.n, 0),
    values: Object.fromEntries(
      metrics.map((m) => [m, (m === "thread" ? s.threads : sum(m)) || null]),
    ) as Record<Metric, number | null>,
  };
}
export function months(s: Summary, year: string, source?: Source) {
  const out = Array<number>(12).fill(0);
  for (const d of s.days)
    if (d.day.startsWith(year) && (!source || d.source === source))
      out[+d.day.slice(5, 7) - 1] += d.n;
  return out;
}
export const yearLength = (year: string) =>
  (Date.UTC(+year + 1, 0, 1) - Date.UTC(+year, 0, 1)) / 86400000;
export const dayAt = (year: string, i: number) =>
  new Date(Date.UTC(+year, 0, i + 1)).toISOString().slice(0, 10);
/** One value per day of the year for a metric, optionally for one platform. */
export function daily(
  s: Summary,
  year: string,
  metric: Metric,
  source?: Source | null,
) {
  const out = new Array<number>(yearLength(year)).fill(0),
    start = Date.UTC(+year, 0, 1);
  for (const d of s.days)
    if (d.day.startsWith(year) && (!source || d.source === source))
      out[(Date.parse(d.day) - start) / 86400000] += amount(d, metric);
  return out;
}
export function dates(year: string) {
  return year
    ? { from: year + "-01-01", to: year + "-12-31" }
    : { from: "", to: "" };
}
const demoData = () => import("./demo");
export async function summary(demo: boolean, year: string): Promise<Summary> {
  return demo ? (await demoData()).summary(year) : invoke("summary", { year });
}
export async function search(
  demo: boolean,
  query: Query,
  anchor = 0,
): Promise<Result> {
  return demo
    ? (await demoData()).search(query, anchor)
    : invoke("search", { query, anchor });
}
export async function people(demo: boolean): Promise<Person[]> {
  return demo ? (await demoData()).people() : invoke("people");
}
export async function scan(demo: boolean): Promise<Finding[]> {
  return demo ? (await demoData()).scan() : invoke("scan");
}
/** A file recognized on this computer. `id` is its place in the native list. */
export type Found = {
  id: number;
  name: string;
  folder: string;
  size: number;
  date: number;
  sources: Source[];
  /** The platform of an HTML export, which cannot be imported. */
  html: Source | null;
  done: boolean;
};
export const discover = () => invoke<Found[]>("discover");
export const fresh = (list: Found[]) =>
  list.filter((f) => !f.done && f.sources.length);

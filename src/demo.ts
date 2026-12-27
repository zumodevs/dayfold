import {
  size,
  type Day,
  type Entry,
  type Finding,
  type Kind,
  type Person,
  type Query,
  type Source,
  type Summary,
} from "./model";
const chats = [
  [
    "Maya Chen",
    "I found the perfect spot for our sunrise hike!",
    "Let’s meet by the station at seven.",
  ],
  [
    "# design-lab",
    "Just shipped the new color system ✨",
    "I like the second version of the logo.",
  ],
  [
    "Alex Rivera",
    "How was the trip to Lisbon?",
    "I’ll send you the photos this evening.",
  ],
  [
    "# photography",
    "Testing my new 35mm lens this weekend.",
    "The light on the water was beautiful.",
  ],
  [
    "Noah Brooks",
    "That last track was so good!",
    "Let’s make a playlist for the road.",
  ],
  [
    "# small-projects",
    "I finally got it working 🎉",
    "Here’s the link https://example.org/studio",
  ],
  [
    "Lina Park",
    "Are we still on for coffee?",
    "I saved you a seat by the window.",
  ],
];
const prompts = [
  "Planning a trip to Japan",
  "Understanding color theory",
  "Ideas for a weekend project",
  "French conversation practice",
  "A guide to urban photography",
  "Learning TypeScript",
  "Building a home studio",
  "History of jazz",
  "Designing a reading nook",
  "Running my first 10K",
];
const tracks = [
  ["Midnight Drive", "Nova Fields"],
  ["Afterglow", "Atlas June"],
  ["Paper Planes", "Iris Vale"],
  ["Into the Blue", "Coastal Lines"],
  ["Slow Motion", "Echo Avenue"],
  ["Daybreak", "Arden Lake"],
  ["Cloudline", "Studio North"],
];
const friends = {
  WhatsApp: ["Lina Park", "Noah Brooks", "Inès Moreau", "Maya Chen"],
  Instagram: ["Maya Chen", "Théo Laurent", "Lina Park"],
};
const lines = [
  "On my way!",
  "Did you see the sky tonight?",
  "Call me when you land.",
  "I found that restaurant again.",
  "Happy birthday 🎂",
  "Sending you the address now.",
  "Look at this https://example.org/lisbon",
  "Same time next week?",
];
const videos = [
  ["Tiny kitchen, big dinner", "Slow Table"],
  ["How bridges are built", "Common Works"],
  ["Live at the lighthouse", "Harbor Sessions"],
  ["Repairing a 1970s radio", "Bench Notes"],
];
/** Events per month in the busiest year, and the hours where they happen. */
const plan: [Source, Kind, number[], number][] = [
  [
    "Discord",
    "message",
    [560, 940, 610, 1180, 720, 980, 640, 1210, 990, 830, 1420, 960],
    21,
  ],
  [
    "WhatsApp",
    "message",
    [310, 280, 350, 330, 420, 510, 620, 580, 390, 360, 340, 520],
    19,
  ],
  [
    "Instagram",
    "message",
    [120, 90, 140, 160, 210, 260, 330, 310, 180, 130, 110, 190],
    22,
  ],
  [
    "ChatGPT",
    "message",
    [130, 210, 170, 300, 190, 240, 290, 220, 370, 280, 420, 360],
    14,
  ],
  [
    "Claude",
    "message",
    [40, 60, 90, 80, 130, 150, 120, 170, 210, 240, 260, 230],
    10,
  ],
  [
    "Spotify",
    "play",
    [340, 440, 550, 490, 640, 510, 600, 750, 580, 810, 660, 890],
    18,
  ],
  [
    "YouTube",
    "watch",
    [90, 80, 110, 70, 95, 60, 85, 120, 100, 130, 125, 160],
    22,
  ],
];
let entries: Entry[] = [];
function data() {
  if (entries.length) return entries;
  let seed = 812;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    // The low bits of this generator repeat quickly. Mix them.
    let x = seed;
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
    x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  }
  const pick = <T>(list: T[], bias = 1) =>
    list[Math.floor(random() ** bias * list.length)];
  const add = (e: Partial<Entry> & Pick<Entry, "source" | "date" | "thread">) =>
    entries.push({
      id: entries.length + 1,
      kind: "message",
      title: "",
      author: "",
      person: "",
      body: "",
      attachments: "",
      ms: null,
      ...e,
    });
  for (let year = 2024; year <= 2026; year++)
    for (const [source, kind, volume, peak] of plan)
      for (let m = 0; m < 12; m++) {
        const length = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
        // Real life comes in bursts: weigh days, then draw from them.
        const weight = Array.from({ length }, (_, d) => {
          const day = new Date(Date.UTC(year, m, d + 1)).getUTCDay();
          return (0.25 + random() ** 2 * 2) * (day % 6 ? 1 : 1.5);
        });
        const sum = weight.reduce((a, b) => a + b);
        const chat = source === "ChatGPT" || source === "Claude";
        let left = Math.round(
          volume[m] * (year === 2026 ? 1 : year === 2025 ? 0.78 : 0.5),
        );
        while (left > 0) {
          let at = random() * sum,
            d = 0;
          while ((at -= weight[d]) > 0 && d < length - 1) d++;
          const spread = (random() + random() + random() - 1.5) * 9;
          const hour = (peak + spread + 24) % 24;
          const start = Date.UTC(year, m, d + 1) + Math.floor(hour * 3600000);
          const run = chat ? 4 : 1 + Math.floor(random() * 5);
          left -= run;
          const topic = pick(prompts),
            talk = pick(chats, 1.25),
            who =
              source === "WhatsApp" || source === "Instagram"
                ? pick(friends[source], 1.2)
                : "";
          // Two friends drift away, so that the People view has a story.
          if (
            (who === "Théo Laurent" &&
              (year > 2025 || (year === 2025 && m > 4))) ||
            (who === "Inès Moreau" && year === 2026 && m > 1)
          )
            continue;
          for (let i = 0; i < run; i++) {
            const date = new Date(
              start + i * (20000 + Math.floor(random() * 90000)),
            ).toISOString();
            if (chat)
              add({
                source,
                date,
                thread: source + start,
                title: topic,
                author: i % 2 ? "assistant" : "user",
                body:
                  i % 2
                    ? "Here are a few ideas to get started."
                    : "Can you help me explore this topic?",
              });
            else if (kind === "play") {
              const [title, author] = pick(tracks, 1.4);
              add({
                source,
                kind,
                date,
                title,
                author,
                thread: author,
                ms: 60000 + Math.floor(random() * 180000),
              });
            } else if (kind === "watch") {
              const [title, author] = pick(videos, 1.3);
              add({ source, kind, date, title, author, thread: author });
            } else if (who)
              add({
                source,
                date,
                thread: who,
                title: who,
                person: who,
                author: random() < 0.55 ? who : "user",
                body: pick(lines),
                attachments: random() < 0.04 ? "photo.jpg" : "",
              });
            else {
              const direct = !talk[0].startsWith("#");
              add({
                source,
                date,
                thread: talk[0],
                title: talk[0],
                author: direct ? talk[0] : "",
                person: direct ? talk[0] : "",
                body: talk[1 + (i % 2)],
                attachments: random() < 0.04 ? "sunrise.jpg" : "",
              });
            }
          }
        }
      }
  // Invented secrets. The card is a public test number.
  for (const [source, who, date, body] of [
    [
      "WhatsApp",
      "Lina Park",
      "2026-03-14T18:22:00.000Z",
      "The Wi-Fi password is maple-canoe-71",
    ],
    [
      "Discord",
      "Noah Brooks",
      "2025-11-02T20:05:00.000Z",
      "password: Tangerine!9",
    ],
    [
      "WhatsApp",
      "Maya Chen",
      "2025-06-21T09:41:00.000Z",
      "Use this card for the tickets 4242 4242 4242 4242",
    ],
    [
      "Discord",
      "Alex Rivera",
      "2024-09-08T13:12:00.000Z",
      "Here is my IBAN GB82 WEST 1234 5698 7654 32",
    ],
  ] as const)
    add({
      source,
      date,
      body,
      thread: who,
      title: who,
      person: who,
      author: source === "Discord" ? who : "user",
    });
  return entries.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
}
function count<T>(list: T[], key: (v: T) => string) {
  const map = new Map<string, number>();
  for (const v of list) map.set(key(v), (map.get(key(v)) ?? 0) + 1);
  return map;
}
export function summary(year: string): Summary {
  const list = data().filter((e) => e.date.startsWith(year));
  const groups = new Map<string, Day & { set: Set<string> }>(),
    hours = new Map<number, number>(),
    threads = new Set<string>();
  for (const e of list) {
    const day = e.date.slice(0, 10),
      key = day + e.source + e.kind;
    let g = groups.get(key);
    if (!g)
      groups.set(
        key,
        (g = {
          day,
          source: e.source,
          kind: e.kind,
          n: 0,
          ms: e.ms === null ? null : 0,
          threads: 0,
          set: new Set(),
        }),
      );
    g.n++;
    if (e.ms !== null) g.ms! += e.ms;
    if (e.kind === "message") {
      g.set.add(e.thread);
      threads.add(e.source + e.thread);
    }
    const at = new Date(e.date),
      slot = at.getUTCDay() * 24 + at.getUTCHours();
    hours.set(slot, (hours.get(slot) ?? 0) + 1);
  }
  const top = (kind: Kind) =>
    Array.from(
      count(
        list.filter((e) => e.kind === kind && e.author),
        (e) => e.author,
      ),
      ([name, n]) => ({ name, n }),
    )
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
  return {
    years: [...new Set(data().map((e) => e.date.slice(0, 4)))],
    days: Array.from(groups.values(), ({ set, ...d }) => ({
      ...d,
      threads: set.size,
    })),
    hours: Array.from(hours, ([k, n]) => [Math.floor(k / 24), k % 24, n]),
    threads: threads.size,
    artists: top("play"),
    channels: top("watch"),
    first: list.at(-1) ?? null,
  };
}
export function people(): Person[] {
  const groups = new Map<string, Entry[]>();
  for (const e of data())
    if (e.person) groups.get(e.person)?.push(e) ?? groups.set(e.person, [e]);
  return Array.from(groups, ([name, list]) => ({
    name,
    n: list.length,
    theirs: list.filter((e) => e.author === name && e.source !== "Discord")
      .length,
    first: list.at(-1)!.date,
    last: list[0].date,
    sources: [...new Set(list.map((e) => e.source))],
    months: [...count(list, (e) => e.date.slice(0, 7))],
  })).sort((a, b) => b.n - a.n);
}
/** The desktop app recognizes many more shapes. This covers the invented ones. */
export function scan(): Finding[] {
  return data().flatMap((entry): Finding[] => {
    const word = /password(?: is|:) (\S+)/.exec(entry.body),
      card = /\b(?:\d{4} ){3}(\d{4})\b/.exec(entry.body),
      iban = /\bGB\d{2}[A-Z0-9 ]+(\d{2})\b/.exec(entry.body);
    if (word)
      return [{ kind: "password", hint: "•••• " + word[1].slice(-1), entry }];
    if (iban) return [{ kind: "iban", hint: "•••• 5432", entry }];
    return card ? [{ kind: "card", hint: "•••• " + card[1], entry }] : [];
  });
}
export function search(q: Query, anchor = 0) {
  const norm = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const terms = norm(q.q).match(/[\p{L}\p{N}]+/gu) ?? [];
  const filtered = data().filter(
    (e) =>
      (!q.source || q.source === e.source) &&
      (!q.thread || q.thread === e.thread) &&
      (!q.person || q.person === e.person) &&
      e.date >= q.from &&
      (!q.to || e.date.slice(0, 10) <= q.to) &&
      (!q.kind ||
        (q.kind === "link"
          ? /https?:\/\//i.test(e.body + e.attachments)
          : q.kind === "file"
            ? e.attachments
            : q.kind === e.kind)) &&
      (!q.q.trim() ||
        (terms.length > 0 &&
          terms.every((t) =>
            norm(
              [e.title, e.body, e.author, e.attachments, e.date].join(" "),
            ).includes(t),
          ))),
  );
  const page = anchor
    ? Math.max(0, Math.floor(filtered.findIndex((e) => e.id === anchor) / size))
    : q.page;
  return {
    page,
    rows: filtered.slice(page * size, (page + 1) * size),
    more: filtered.length > (page + 1) * size,
  };
}

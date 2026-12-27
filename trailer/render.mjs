// Render the trailer from the production interface: node trailer/render.mjs en owner/dayfold
// Needs `npm run build` first, and FFMPEG pointing to a build with libx264.
import { chromium } from "playwright";
import * as icons from "simple-icons";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { music } from "./music.mjs";
const [lang = "en", repo = "", only, stills] = process.argv.slice(2),
  ffmpeg = process.env.FFMPEG ?? "ffmpeg",
  work = process.env.WORK ?? "test-results/trailer",
  FPS = 60;
mkdirSync(work, { recursive: true });
const names =
  "Discord Whatsapp Instagram Messenger Telegram Snapchat Openai Claude Googlegemini Spotify Youtube Netflix Tiktok Reddit X";
const dark = ["Openai", "Tiktok", "X"];
const list = names.split(" ").map((n) => {
  const i = icons["si" + n];
  return { path: i.path, color: dark.includes(n) ? null : "#" + i.hex };
});
const assets = readdirSync("dist/assets"),
  demo = assets.find((f) => f.startsWith("demo-")),
  font = assets.find((f) => f.endsWith(".woff2"));
/** Stand in for the native side with the same fictional records as the public demo. */
function host({ demo }) {
  if (location.pathname !== "/app.html") return;
  const q = new URLSearchParams(location.search);
  localStorage.lang = q.get("lang");
  localStorage.theme = q.get("theme");
  localStorage.auto = "1";
  let full = q.get("start") === "full",
    unlocked = false,
    next = 1;
  const calls = new Map(),
    heard = {},
    wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    data = () => import("/assets/" + demo),
    emit = (event, payload) =>
      heard[event]?.forEach((id) => calls.get(id)?.({ event, id, payload }));
  const blank = {
    years: [],
    days: [],
    hours: [],
    threads: 0,
    artists: [],
    channels: [],
    first: null,
  };
  const day = Date.UTC(2026, 11, 20);
  const files = [
    ["package.zip", "Discord", 48.2e6],
    ["WhatsApp Chat with Maya Chen.zip", "WhatsApp", 3.1e6],
    ["instagram-2026-12-18.zip", "Instagram", 212e6],
    ["conversations (1).zip", "ChatGPT", 17.4e6],
    ["data-export.zip", "Claude", 5.8e6],
    ["my_spotify_data.zip", "Spotify", 9.6e6],
    ["takeout-20261219.zip", "YouTube", 2.4e6],
  ].map(([name, s, size], id) => ({
    id,
    name,
    size,
    folder: id % 3 ? "downloads" : "downloads/exports",
    date: day - id * 9e7,
    sources: [s],
    html: null,
    done: false,
  }));
  let first = true;
  const commands = {
    location: () => [
      "C:\\Users\\you\\AppData\\Local\\Dayfold\\history.db",
      true,
    ],
    unlock: () => void (unlocked = true),
    summary: async ({ year }) => (full ? (await data()).summary(year) : blank),
    search: async ({ query, anchor }) => (await data()).search(query, anchor),
    people: async () => (await data()).people(),
    scan: async () => (await data()).scan(),
    async discover() {
      if (first || full) return ((first = false), []);
      for (let i = 0; i < 24; i++) {
        await wait(62);
        emit("discover", {
          folder: ["downloads", "desktop", "documents"][i >> 3],
          files: 137 * (i + 1),
          item: null,
        });
        if (i > 3 && i % 3 === 0 && files[i / 3 - 2])
          emit("discover", { folder: "", files: 0, item: files[i / 3 - 2] });
      }
      return files.map((f) => ({ ...f }));
    },
    async import_file({ found }) {
      const f = files[found],
        all = (await data())
          .summary("")
          .days.filter((d) => d.source === f.sources[0]),
        n = all.reduce((s, d) => s + d.n, 0),
        dates = all.map((d) => d.day).sort();
      for (let i = 1; i <= 8; i++) {
        await wait(24);
        emit("progress", {
          bytes: i,
          total: 8,
          added: Math.round((n * i) / 8),
          duplicates: 0,
          skipped: 0,
          counts: { [f.sources[0]]: Math.round((n * i) / 8) },
          first: dates[0],
          last: dates.at(-1),
        });
      }
      f.done = full = true;
      return {
        bytes: 8,
        total: 8,
        added: n,
        duplicates: 0,
        skipped: 0,
        counts: { [f.sources[0]]: n },
        first: dates[0],
        last: dates.at(-1),
      };
    },
    "plugin:event|listen": ({ event, handler }) => (
      (heard[event] ??= []).push(handler),
      handler
    ),
    "plugin:window|is_maximized": () => false,
  };
  window.isTauri = true;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { label: "main", windowLabel: "main" },
    },
    transformCallback: (fn) => (calls.set(next, fn), next++),
    unregisterCallback: (id) => calls.delete(id),
    invoke: async (c, a = {}) => commands[c]?.(a) ?? null,
  };
}
/** CSS and browser animations follow the frame number instead of the real clock. */
function follow(ms) {
  const seen = (window.__seen ??= new WeakMap());
  for (const a of document.getAnimations()) {
    if (!seen.has(a)) {
      a.pause();
      seen.set(a, ms);
    }
    const now = ms - seen.get(a),
      end = a.effect.getComputedTiming().endTime;
    if (now >= end) a.finish();
    else a.currentTime = now;
  }
}
const L = (en, fr) => (lang === "fr" ? fr : en);
const click = (f, name) =>
  f.evaluate((name) => {
    const b = [...document.querySelectorAll("button")].filter((b) =>
      (b.getAttribute("aria-label") ?? b.innerText).trim().startsWith(name),
    );
    if (!b.length) throw Error("no button " + name);
    b.at(-1).click();
  }, name);
const river = (f, x, y) =>
  f.evaluate(
    ([x, y]) => {
      const e = document.elementFromPoint(x, y);
      (document.querySelector(".river canvas").contains(e)
        ? e
        : document.body
      ).dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          clientX: x,
          clientY: y,
        }),
      );
    },
    [x, y],
  );
const type = (f, v) =>
  f.evaluate((v) => {
    const i = document.querySelector(".palette input");
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(i, v);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  }, v);
const key = (f, k) =>
  f.evaluate(
    (k) =>
      document
        .querySelector(".palette input")
        .dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })),
    k,
  );
const settings = L("Settings", "Paramètres");
const ease = (x) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x));
// Actions are [seconds, function]. `each` runs on every frame.
const film = {
  open: { length: 7.2 },
  find: {
    length: 7.2,
    acts: [
      [0.35, (f) => click(f, L("Import data", "Importer"))],
      [3.55, (f) => click(f, L("Import 7", "Importer 7"))],
    ],
  },
  days: {
    length: 4.8,
    before: (f) => click(f, settings),
    acts: [[0.35, (f) => click(f, L("Overview", "Vue d’ensemble"))]],
    async each(f, s, page) {
      const k = ease((s - 1.7) / 2.5),
        x = 420 + 830 * k,
        y = 430 + Math.sin(k * 5) * 30;
      await page.evaluate(
        ([x, y, o]) => point(x, y, o),
        [x, y, ease((s - 1.4) / 0.3)],
      );
      if (s > 1.7) await river(f, x, y);
    },
  },
  search: {
    length: 4.8,
    acts: [
      [
        0.75,
        (f) => f.evaluate(() => document.querySelector(".topSearch").click()),
      ],
      ...[..."lisbon"].map((_, i) => [
        1.35 + i * 0.11,
        (f) => type(f, "lisbon".slice(0, i + 1)),
      ]),
      [2.55, (f) => key(f, "ArrowDown")],
      [2.8, (f) => key(f, "ArrowDown")],
      [3.25, (f) => key(f, "Enter")],
    ],
  },
  people: {
    length: 7.2,
    before: (f) => click(f, settings),
    acts: [
      [0.35, (f) => click(f, L("People", "Personnes"))],
      [2.1, (f) => click(f, L("Lost touch", "Perdus de vue"))],
      [3.7, (f) => click(f, L("Sensitive data", "Données sensibles"))],
    ],
  },
  local: { length: 4.8 },
  end: { length: 4.8 },
};
const browser = await chromium.launch();
async function render(name) {
  const { length, before, acts = [], each } = film[name],
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140",
    }),
    page = await context.newPage();
  page.on("pageerror", (e) => console.log(name, e.message));
  await context.addInitScript(host, { demo });
  await page.clock.install({ time: new Date("2026-12-27T12:00:00Z") });
  await page.route("**/*", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/icons.json") return r.fulfill({ json: list });
    const file = {
      "/": "trailer/index.html",
      "/scenes.js": "trailer/scenes.js",
      "/app.html": "dist/index.html",
      "/inter.woff2": "dist/assets/" + font,
    }[path];
    return r.fulfill({ path: file ?? join("dist", path) });
  });
  await page.goto(
    `https://test.local/?scene=${name}&lang=${lang}&link=${encodeURIComponent("github.com/" + repo)}`,
  );
  let ms = 0;
  const step = async (n = 1) => {
    ms += (n * 1000) / FPS;
    await page.clock.runFor(Math.round(ms) - Math.round(ms - (n * 1000) / FPS));
    await Promise.all(
      page.frames().map((f) => f.evaluate(follow, ms).catch(() => {})),
    );
  };
  const until = async (f, test) => {
    for (let i = 0; i < 400; i++) {
      if (await f.evaluate(test).catch(() => false)) return;
      await step(3);
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error(name + " did not start");
  };
  await until(page.mainFrame(), () => window.ready);
  const f = page.frames()[1];
  if (f) {
    await until(f, () => document.querySelector("[name=key]"));
    await f.evaluate(() => {
      document.querySelector("[name=key]").value = "a fictional passphrase";
      document.querySelector("form").requestSubmit();
    });
    await until(f, () => document.querySelector(".blank, .event"));
    await f.addStyleTag({ content: ":focus-visible{outline:none!important}" });
    if (before) await before(f);
    for (let i = 0; i < 90; i++) await step(2);
  }
  await page.evaluate(() => document.fonts.ready);
  const frames = Math.round(length * FPS),
    picks = stills?.split(",").map((s) => Math.round(s * FPS));
  let enc;
  if (!picks) {
    enc = spawn(
      ffmpeg,
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-c:v",
        "mjpeg",
        "-r",
        FPS,
        "-i",
        "-",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "16",
        "-pix_fmt",
        "yuv420p",
        `${work}/${lang}-${name}.mp4`,
      ].map(String),
      { stdio: ["pipe", "inherit", "inherit"] },
    );
  }
  const todo = [...acts];
  for (let i = 0; i < frames; i++) {
    const s = i / FPS;
    while (todo.length && todo[0][0] <= s) await todo.shift()[1](f);
    if (each) await each(f, s, page);
    await page.evaluate(([s, l]) => draw(s, l), [s, length]);
    if (!picks || picks.includes(i)) {
      const shot = await page.screenshot({ type: "jpeg", quality: 96 });
      if (picks)
        writeFileSync(`${work}/${lang}-${name}-${s.toFixed(1)}.jpg`, shot);
      else if (!enc.stdin.write(shot))
        await new Promise((r) => enc.stdin.once("drain", r));
    }
    await step();
  }
  if (enc) {
    enc.stdin.end();
    await new Promise((r, no) =>
      enc.on("close", (c) => (c ? no(Error("ffmpeg " + c)) : r())),
    );
  }
  await context.close();
}
const queue = only && only !== "all" ? only.split(",") : Object.keys(film);
const order = Object.keys(film);
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) await render(queue.shift());
  }),
);
await browser.close();
if (!stills) {
  writeFileSync(
    `${work}/${lang}.txt`,
    order.map((n) => `file '${lang}-${n}.mp4'`).join("\n"),
  );
  writeFileSync(`${work}/music.wav`, music());
  execFileSync(ffmpeg, [
    "-y",
    "-loglevel",
    "error",
    "-f",
    "concat",
    "-i",
    `${work}/${lang}.txt`,
    "-i",
    `${work}/music.wav`,
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-af",
    "volume=6dB,alimiter=limit=0.89:level=false",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    "-shortest",
    `${work}/dayfold-trailer-${lang}.mp4`,
  ]);
  console.log("done", lang);
}

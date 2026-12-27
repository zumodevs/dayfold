import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import {
  amount,
  daily,
  dayAt,
  metrics,
  months,
  sources,
  totals,
  yearLength,
  type Metric,
  type Source,
  type Summary,
} from "./model";
import { Brand, useText } from "./ui";

/** Counts from the previous figure to the next one. */
export function Count({ value }: { value: number }) {
  const { number } = useText(),
    still = useReducedMotion(),
    ref = useRef<HTMLSpanElement>(null),
    last = useRef(0);
  const text = (n: number) => number(n, value < 10 ? 1 : 0);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (still || from === value) {
      if (ref.current) ref.current.textContent = text(value);
      return;
    }
    const run = animate(from, value, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (n) => {
        if (ref.current) ref.current.textContent = text(n);
      },
    });
    return () => run.stop();
  }, [value, still, number(1000.5, 1)]);
  return <span ref={ref}>{text(value)}</span>;
}
export function Figures({
  s,
  previous,
  year,
  metric,
  set,
}: {
  s: Summary;
  previous?: Summary;
  year: string;
  metric: Metric;
  set: (m: Metric) => void;
}) {
  const { number, metric: names } = useText();
  const now = totals(s).values,
    before = previous && totals(previous).values;
  return (
    <div className="figures">
      {metrics
        .filter((m) => now[m] !== null)
        .map((m, i) => {
          const prev = before?.[m],
            delta = prev ? Math.round((now[m]! / prev - 1) * 100) : null;
          return (
            <button
              className="stat rise"
              style={{ "--i": i } as CSSProperties}
              key={m}
              aria-pressed={metric === m}
              onClick={() => set(m)}
            >
              {metric === m && (
                <motion.i
                  layoutId="metric"
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                />
              )}
              <span>{names[m]}</span>
              <strong>
                <Count value={now[m]!} />
              </strong>
              {delta !== null && (
                <small className={delta < 0 ? "negative" : "positive"}>
                  {delta < 0 ? (
                    <ArrowDownRight size={13} />
                  ) : (
                    <ArrowUpRight size={13} />
                  )}
                  {number(Math.abs(delta))}% <em>{+year - 1}</em>
                </small>
              )}
            </button>
          );
        })}
    </div>
  );
}

const ease = (t: number) => 1 - (1 - t) ** 4;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
/** Centered moving average, to compare years without daily noise. */
function smooth(v: number[], span = 10) {
  return v.map((_, i) => {
    const part = v.slice(Math.max(0, i - span), i + span + 1);
    return part.reduce((a, b) => a + b, 0) / part.length;
  });
}
/**
 * One line per day of the year. The pointer opens a lens that spreads the days
 * around it. Click a day to open it, or drag to open a period.
 */
export function River({
  s,
  previous,
  year,
  metric,
  lit,
  pick,
}: {
  s: Summary;
  previous?: Summary;
  year: string;
  metric: Metric;
  lit: Source | null;
  pick: (from: string, to: string) => void;
}) {
  const { t, date, number, metric: names } = useText(),
    still = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [day, hover] = useState<number | null>(null),
    [start, drag] = useState<number | null>(null);
  const n = yearLength(year);
  const values = useMemo(() => daily(s, year, metric), [s, year, metric]);
  const part = useMemo(
    () => (lit ? daily(s, year, metric, lit) : values.map(() => 0)),
    [s, year, metric, lit, values],
  );
  const past = useMemo(
    () =>
      previous
        ? smooth(daily(previous, String(+year - 1), metric)).slice(0, n)
        : null,
    [previous, year, metric, n],
  );
  const top = Math.max(...values, 1);
  // Everything the painter needs lives in one mutable object, outside React.
  const view = useRef({
    n,
    from: [] as number[],
    now: [] as number[],
    to: [] as number[],
    litFrom: [] as number[],
    litNow: [] as number[],
    litTo: [] as number[],
    past: null as number[] | null,
    born: 0,
    wave: 480,
    dim: 0,
    dimTo: 0,
    lens: 0,
    lensTo: 0,
    x: 0,
    xTo: 0,
    day: null as number | null,
    start: null as number | null,
    frame: 0,
    still: false,
  }).current;
  /** Horizontal position of a day boundary after the lens. */
  function place(u: number, w: number) {
    const d = u - view.x,
      side = d < 0 ? view.x : w - view.x,
      r = Math.min(130, side);
    if (Math.abs(d) >= r || r <= 0) return u;
    const k = 2.4 * view.lens,
      q = Math.abs(d) / r;
    return view.x + Math.sign(d) * r * (((k + 1) * q) / (k * q + 1));
  }
  function paint() {
    const el = canvas.current;
    if (!el) return;
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = devicePixelRatio || 1;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    const c = el.getContext("2d")!,
      css = getComputedStyle(el),
      ink = css.getPropertyValue("--ink"),
      fold = css.getPropertyValue("--fold");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const edge = (i: number) => place((i / view.n) * w, w),
      y = (v: number) => v * (h - 6);
    if (view.start !== null && view.day !== null) {
      const a = edge(Math.min(view.start, view.day)),
        b = edge(Math.max(view.start, view.day) + 1);
      c.globalAlpha = 0.13;
      c.fillStyle = fold;
      c.fillRect(a, 0, b - a, h);
    }
    for (let i = 0; i < view.n; i++) {
      const a = edge(i),
        b = edge(i + 1),
        gap = Math.min(1.5, (b - a) * 0.34),
        on = i === view.day,
        tall = Math.max(y(view.now[i] ?? 0), 1);
      c.fillStyle = on && !view.dim ? fold : ink;
      c.globalAlpha = on ? 1 : 0.78 - 0.6 * view.dim;
      c.fillRect(a, h - tall, b - a - gap, tall);
      const share = y(view.litNow[i] ?? 0);
      if (share > 0.2) {
        c.globalAlpha = 1;
        c.fillStyle = fold;
        c.fillRect(a, h - share, b - a - gap, share);
      }
    }
    if (view.past) {
      c.beginPath();
      view.past.forEach((v, i) => {
        const x = (edge(i) + edge(i + 1)) / 2;
        i ? c.lineTo(x, h - y(v)) : c.moveTo(x, h - y(v));
      });
      // A pale halo keeps the line readable over the bars.
      c.lineJoin = "round";
      c.globalAlpha = 0.85;
      c.strokeStyle = css.getPropertyValue("--paper");
      c.lineWidth = 4.5;
      c.stroke();
      c.globalAlpha = 1;
      c.strokeStyle = fold;
      c.lineWidth = 1.6;
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  function run() {
    if (view.frame) return;
    const step = (now: number) => {
      view.frame = 0;
      let busy = false;
      for (let i = 0; i < view.n; i++) {
        const q = view.still
          ? 1
          : clamp((now - view.born - (i / view.n) * view.wave) / 620, 0, 1);
        if (q < 1) busy = true;
        const e = ease(q);
        view.now[i] =
          (view.from[i] ?? 0) + ((view.to[i] ?? 0) - (view.from[i] ?? 0)) * e;
        view.litNow[i] =
          (view.litFrom[i] ?? 0) +
          ((view.litTo[i] ?? 0) - (view.litFrom[i] ?? 0)) * e;
      }
      const follow = (a: number, b: number, k: number) => {
        if (view.still || Math.abs(b - a) < 0.002) return b;
        busy = true;
        return a + (b - a) * k;
      };
      view.lens = follow(view.lens, view.lensTo, 0.16);
      view.x = follow(view.x, view.xTo, 0.32);
      view.dim = follow(view.dim, view.dimTo, 0.16);
      paint();
      if (busy) view.frame = requestAnimationFrame(step);
    };
    view.frame = requestAnimationFrame(step);
  }
  useEffect(() => {
    const first = !view.to.length,
      moved = first || view.to.some((v, i) => v !== values[i] / top);
    Object.assign(view, {
      n,
      from: [...view.now],
      to: values.map((v) => v / top),
      litFrom: [...view.litNow],
      litTo: part.map((v) => v / top),
      past: past && past.map((v) => Math.min(1, v / top)),
      born: performance.now(),
      wave: first ? 700 : moved ? 320 : 120,
      dimTo: lit ? 1 : 0,
      still: !!still,
    });
    run();
  }, [values, part, past, still]);
  useEffect(() => {
    view.day = day;
    view.start = start;
    run();
  }, [day, start]);
  useEffect(() => {
    const size = new ResizeObserver(paint),
      theme = new MutationObserver(paint);
    size.observe(canvas.current!);
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => {
      size.disconnect();
      theme.disconnect();
      cancelAnimationFrame(view.frame);
      view.frame = 0;
    };
  }, []);
  function locate(clientX: number) {
    const box = canvas.current!.getBoundingClientRect(),
      x = clamp(clientX - box.left, 0, box.width - 1);
    let i = 0;
    while (i < n - 1 && place(((i + 1) / n) * box.width, box.width) <= x) i++;
    return { x, i };
  }
  const open = (a: number, b: number) =>
    pick(dayAt(year, Math.min(a, b)), dayAt(year, Math.max(a, b)));
  const leave = () => {
    view.lensTo = 0;
    hover(null);
    drag(null);
    run();
  };
  function keys(e: KeyboardEvent) {
    const jump = {
      ArrowLeft: -1,
      ArrowRight: 1,
      PageUp: -30,
      PageDown: 30,
      Home: -n,
      End: n,
    }[e.key];
    if (e.key === "Enter" && day !== null) open(day, day);
    if (!jump) return;
    e.preventDefault();
    const next = clamp((day ?? (jump > 0 ? -1 : n)) + jump, 0, n - 1);
    view.xTo = ((next + 0.5) / n) * canvas.current!.clientWidth;
    view.lensTo = 1;
    hover(next);
  }
  const show = (v: number) => number(v, v < 10 && metric === "hours" ? 1 : 0);
  const long = (i: number) =>
    date(dayAt(year, i), { weekday: "long", day: "numeric", month: "long" });
  const detail =
    day === null
      ? []
      : s.days.filter((d) => d.day === dayAt(year, day) && amount(d, metric));
  const best = values.indexOf(Math.max(...values));
  return (
    <figure className="river">
      <figcaption>
        {day !== null ? (
          <>
            <b>
              {start !== null && start !== day
                ? date(dayAt(year, Math.min(start, day)), {
                    day: "numeric",
                    month: "short",
                  }) +
                  " → " +
                  date(dayAt(year, Math.max(start, day)), {
                    day: "numeric",
                    month: "short",
                  })
                : long(day)}
            </b>
            <strong>
              {show(
                start === null
                  ? values[day]
                  : values
                      .slice(Math.min(start, day), Math.max(start, day) + 1)
                      .reduce((a, b) => a + b, 0),
              )}
            </strong>
            <span className="mix">
              {start === null &&
                detail.map((d) => (
                  <span key={d.source}>
                    <Brand source={d.source} />
                    {show(amount(d, metric))}
                  </span>
                ))}
            </span>
          </>
        ) : (
          <>
            <b>
              {names[metric]} {t("per day", "par jour")}
              {lit && " · " + lit}
            </b>
            <span>
              {t("Peak on ", "Record le ")}
              {date(dayAt(year, best), {
                day: "numeric",
                month: "long",
              })}{" "}
              · {show(values[best])}
            </span>
          </>
        )}
        {past && (
          <span className="trend">
            <i />
            {+year - 1}, {t("3-week average", "moyenne sur 3 semaines")}
          </span>
        )}
      </figcaption>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="slider"
        aria-label={
          names[metric] +
          " " +
          t(
            "per day. Arrow keys change the day, Enter opens it.",
            "par jour. Les flèches changent de jour, Entrée l’ouvre.",
          )
        }
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={(day ?? best) + 1}
        aria-valuetext={long(day ?? best) + ", " + show(values[day ?? best])}
        onKeyDown={keys}
        onBlur={leave}
        onPointerMove={(e) => {
          const p = locate(e.clientX);
          if (!view.lensTo) view.x = p.x;
          view.xTo = p.x;
          view.lensTo = 1;
          if (p.i !== day) hover(p.i);
          else run();
        }}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) leave();
        }}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const { i } = locate(e.clientX);
          hover(i);
          drag(i);
        }}
        onPointerUp={(e) => {
          if (start === null) return;
          const { i } = locate(e.clientX);
          drag(null);
          open(start, i);
        }}
        onPointerCancel={leave}
      />
      <div className="axis">
        {Array.from({ length: 12 }, (_, m) => {
          const from = new Date(Date.UTC(+year, m, 1)),
            to = new Date(Date.UTC(+year, m + 1, 0));
          const iso = (d: Date) => d.toISOString().slice(0, 10);
          return (
            <button
              className="month"
              key={m}
              style={{ flexGrow: to.getUTCDate() }}
              aria-label={date(iso(from), { month: "long", year: "numeric" })}
              onClick={() => pick(iso(from), iso(to))}
            >
              {date(iso(from), { month: "short" })}
            </button>
          );
        })}
      </div>
    </figure>
  );
}
export function Platforms({
  s,
  year,
  pick,
  light,
}: {
  s: Summary;
  year: string;
  pick: (p: Source) => void;
  light: (p: Source | null) => void;
}) {
  const { t, number } = useText();
  const { counts, all } = totals(s);
  const list = sources
    .filter((p) => counts[p])
    .sort((a, b) => counts[b] - counts[a]);
  return (
    <section>
      <h2>{t("Platforms", "Plateformes")}</h2>
      <div className="table" onMouseLeave={() => light(null)}>
        {list.map((p, i) => {
          const m = months(s, year, p),
            high = Math.max(...m, 1);
          return (
            <button
              className="line rise"
              style={{ "--i": i + 4 } as CSSProperties}
              key={p}
              onClick={() => pick(p)}
              onMouseEnter={() => light(p)}
              onFocus={() => light(p)}
              onBlur={() => light(null)}
            >
              <Brand source={p} />
              <span>{p}</span>
              <span className="mini" aria-hidden>
                {m.map((v, k) => (
                  <i key={k} style={{ height: (v / high) * 100 + "%" }} />
                ))}
              </span>
              <b>
                <Count value={counts[p]} />
              </b>
              <small>{number((counts[p] * 100) / all, 0)}%</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
/** Activity by weekday and hour, on this computer's clock. */
export function Rhythm({ s }: { s: Summary }) {
  const { t, date, number } = useText(),
    [spot, set] = useState<[number, number] | null>(null);
  const grid = useMemo(() => {
    const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const [d, h, n] of s.hours) g[(d + 6) % 7][h] += n;
    return g;
  }, [s]);
  const high = Math.max(...grid.flat(), 1);
  // 1 January 2024 is a Monday.
  const name = (d: number, weekday: "long" | "short") =>
    date(new Date(Date.UTC(2024, 0, 1 + d)).toISOString(), { weekday });
  const best = grid.flat().indexOf(high);
  const [d, h] = spot ?? [Math.floor(best / 24), best % 24];
  return (
    <section>
      <div className="flex items-center justify-between">
        <h2>{t("Your week", "Votre semaine")}</h2>
        <span className="subtle spot">
          {spot === null && t("Busiest: ", "Le plus actif : ")}
          {name(d, "long")} {h} h · {number(grid[d][h])}
        </span>
      </div>
      <div className="rhythm" onMouseLeave={() => set(null)}>
        {grid.map((row, i) => (
          <div key={i}>
            <small data-on={spot?.[0] === i}>{name(i, "short")}</small>
            {row.map((v, k) => (
              <span
                key={k}
                onMouseEnter={() => set([i, k])}
                data-on={d === i && h === k}
              >
                <i
                  style={
                    {
                      "--v": Math.sqrt(v / high),
                      "--i": i + k,
                    } as CSSProperties
                  }
                />
              </span>
            ))}
          </div>
        ))}
        <div aria-hidden>
          <small />
          {Array.from({ length: 24 }, (_, k) => (
            <em key={k} data-on={spot?.[1] === k}>
              {k % 6 === 0 || spot?.[1] === k ? k : ""}
            </em>
          ))}
        </div>
      </div>
    </section>
  );
}

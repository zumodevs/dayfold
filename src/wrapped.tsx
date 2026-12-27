import { sheets } from "./chrome";
import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { invoke } from "@tauri-apps/api/core";
import { Download, ShieldCheck } from "lucide-react";
import { desktop, metrics, months, totals, type Summary } from "./model";
import { errorText, useText } from "./ui";
export function Wrapped({
  year,
  s,
  previous,
  demo,
  all,
  selectYear,
}: {
  all: Summary;
  selectYear: (year: string) => void;
  year: string;
  s: Summary;
  previous?: Summary;
  demo: boolean;
}) {
  const { t, number, metric, lang } = useText();
  const [off, hide] = useState<string[]>(["compare"]),
    [notice, alert] = useState("");
  const ref = useRef<HTMLCanvasElement>(null);
  const vals = totals(s).values,
    figures = metrics.filter((m) => vals[m] !== null);
  const fmt = (n: number) => number(n, n < 10 ? 1 : 0);
  const prev = previous && totals(previous).all;
  const change = prev ? Math.round((totals(s).all / prev - 1) * 100) : null;
  const options = [
    ...figures.map((m) => [m, metric[m], fmt(vals[m]!)]),
    ["months", t("Monthly activity", "Activité mensuelle"), ""],
    ...(change === null
      ? []
      : [
          [
            "compare",
            t("Year comparison", "Comparaison annuelle"),
            number(change) + "%",
          ],
        ]),
  ];
  const shown = (id: string) => !off.includes(id);
  const history = all.years.map((y) => ({
    y,
    total: all.days
      .filter((b) => b.day.startsWith(y))
      .reduce((count, b) => count + b.n, 0),
  }));
  const paint = useRef<(grow: number) => void>(() => {}),
    still = useReducedMotion();
  function draw(grow: number) {
    const ctx = ref.current!.getContext("2d")!;
    ctx.fillStyle = "#1c1c19";
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.save();
    ctx.translate(700, 26);
    ctx.scale(6.2, 6.2);
    sheets.forEach((d, i) => {
      ctx.fillStyle = ["#ffbd96", "#ff9358", "#f4551c"][i];
      ctx.fill(new Path2D(d));
    });
    ctx.restore();
    ctx.fillStyle = "#52524d";
    ctx.fillRect(80, 480, 920, 2);
    function print(
      text: string,
      x: number,
      y: number,
      px: number,
      color = "#fff",
      max = 900,
    ) {
      ctx.fillStyle = color;
      ctx.font = "650 " + px + 'px "Inter Variable", sans-serif';
      ctx.fillText(text, x, y, max);
    }
    print("Dayfold", 76, 106, 43);
    print("Digital Wrapped", 76, 226, 76);
    print(year, 70, 409, 193, "#ff8854");
    const list = figures.filter(shown),
      cols = list.length > 4 ? 3 : 2;
    list.forEach((m, i) => {
      const x = 80 + (i % cols) * (cols === 3 ? 317 : 475),
        y = 600 + Math.floor(i / cols) * 166,
        w = cols === 3 ? 290 : 430;
      print(fmt(vals[m]!), x, y, cols === 3 ? 70 : 87, "#fff", w);
      print(metric[m], x, y + 53, cols === 3 ? 30 : 37, "#cccac3", w);
    });
    if (shown("months")) {
      const data = months(s, year),
        max = Math.max(...data, 1);
      data.forEach((v, i) => {
        const h =
          ((190 * v) / max) * Math.min(1, Math.max(0, grow * 1.6 - i * 0.055));
        ctx.fillStyle = v === max ? "#ff6c30" : "#f2efe8";
        ctx.beginPath();
        ctx.roundRect(80 + i * 78, 1080 - h, 54, h, 7);
        ctx.fill();
        print(
          new Intl.DateTimeFormat(lang, { month: "narrow" }).format(
            new Date(2020, i, 1),
          ),
          90 + i * 78,
          1130,
          30,
        );
      });
    }
    if (shown("compare") && change !== null)
      print(
        (change > 0 ? "+" : "") +
          number(change) +
          "% " +
          t("activity", "d’activité") +
          " vs " +
          (+year - 1),
        80,
        1210,
        40,
      );
    print(
      demo
        ? t("Fictional demo data", "Données fictives")
        : t(
            "Your digital life belongs to you.",
            "Votre vie numérique vous appartient.",
          ),
      80,
      1290,
      33,
      "#bbb9b0",
    );
  }
  paint.current = draw;
  useEffect(() => draw(1), [s, off, lang, change, demo, year]);
  useEffect(() => {
    alert("");
    if (still) return;
    const run = animate(0, 1, {
      duration: 1.1,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (n) => paint.current(n),
    });
    return () => run.stop();
  }, [year, still]);
  async function save() {
    try {
      draw(1);
      const blob = await new Promise<Blob>((resolve, reject) =>
        ref.current!.toBlob((b) => (b ? resolve(b) : reject()), "image/png"),
      );
      if (desktop)
        await invoke("save_png", {
          bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
        });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "Dayfold-" + year + ".png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      }
      alert(t("PNG exported", "PNG exporté"));
    } catch (e) {
      if (e !== "dismissed") alert(errorText(e, t));
    }
  }
  return (
    <div className="wrapped">
      <canvas
        className="rise"
        aria-label={"Digital Wrapped " + year}
        ref={ref}
        width={1080}
        height={1350}
      />
      <section className="settings rise">
        <h2>{t("Customize your card", "Personnaliser la carte")}</h2>
        <p>
          {t(
            "Choose what appears on your PNG. Only the preview will be exported.",
            "Choisissez les éléments du PNG. Seul cet aperçu sera exporté.",
          )}
        </p>
        {options.map(([id, name, value]) => (
          <label className="choice" key={id}>
            <input
              type="checkbox"
              checked={shown(id)}
              onChange={() => {
                hide(shown(id) ? [...off, id] : off.filter((o) => o !== id));
                alert("");
              }}
            />
            {name}
            <b>{value}</b>
          </label>
        ))}
        <p>
          <ShieldCheck size={17} />
          {t(
            "Names and message content are always excluded. Nothing is posted online.",
            "Noms et contenus privés exclus. Aucune publication en ligne.",
          )}
        </p>
        <button className="primary" onClick={save}>
          <Download size={17} />
          {t("Save PNG", "Enregistrer le PNG")}
        </button>
        {notice && <p role="status">{notice}</p>}
        <h2>{t("Activity by year", "Activité par an")}</h2>
        {history.map(({ y, total }) => (
          <button
            key={y}
            className="yearLine"
            aria-pressed={year === y}
            onClick={() => selectYear(y)}
          >
            {y}
            <span>
              <i
                style={{
                  width:
                    (total / Math.max(...history.map((row) => row.total))) *
                      100 +
                    "%",
                }}
              />
            </span>
            <b>{number(total)}</b>
          </button>
        ))}
        <small className="subtle">
          {t(
            "For your reference only. The history below the controls is never included in the PNG.",
            "Cet historique reste privé et ne figure jamais dans le PNG.",
          )}
        </small>
      </section>
    </div>
  );
}

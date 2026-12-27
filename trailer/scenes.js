// Each scene draws itself for a time in seconds. Nothing here depends on the real clock.
const params = new URLSearchParams(location.search),
  scene = params.get("scene"),
  fr = params.get("lang") === "fr",
  t = (en, f) => (fr ? f : en);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  out = (x) => 1 - (1 - clamp(x)) ** 4,
  both = (x) => (
    (x = clamp(x)),
    x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2
  ),
  spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-6.5 * x) * Math.cos(9 * x)),
  mix = (a, b, k) => a + (b - a) * k;
const add = (tag, cls, html = "", parent = document.body) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.innerHTML = html;
  parent.append(e);
  return e;
};
function backdrop(light) {
  document.body.classList.toggle("light", light);
  const colors = light
    ? ["#ff9b6699", "#ffc9ae99", "#c9b8ff77"]
    : ["#ff5a1c55", "#7a2cff30", "#ff8a4a2e"];
  const blobs = colors.map((c) => {
    const e = add("div", "blob");
    e.style.background = `radial-gradient(closest-side, ${c}, transparent)`;
    return e;
  });
  return (s) =>
    blobs.forEach((e, i) => {
      const a = s * 0.22 + i * 2.3;
      e.style.transform = `translate(${960 + Math.cos(a) * 640}px, ${560 + Math.sin(a * 1.3) * 380}px)`;
    });
}
/** Words rise one after the other, then leave together. */
function text(string, { from, to = 99, top, small }) {
  const e = add("div", "text" + (small ? " small" : ""));
  e.style.top = top + "px";
  const words = string.split(" ").map((w) => add("span", "", w + " ", e));
  return (s) => {
    const gone = out((s - to) / 0.35);
    words.forEach((w, i) => {
      const k = out((s - from - i * 0.075) / 0.7);
      w.style.opacity = k * (1 - gone);
      w.style.transform = `translateY(${(1 - k) * 60 - gone * 30}px)`;
      w.style.filter = `blur(${(1 - k) * 14 + gone * 10}px)`;
    });
  };
}
const sheets = [
  "M6 11a6 6 0 0 1 6-6h20a27 27 0 0 1 0 54H12a6 6 0 0 1-6-6z",
  "M6 22a6 6 0 0 1 6-6h20a21.5 21.5 0 0 1 0 43H12a6 6 0 0 1-6-6z",
  "M6 33a6 6 0 0 1 6-6h20a16 16 0 0 1 0 32H12a6 6 0 0 1-6-6z",
];
function logo(x, y, size, from, spread = () => 0) {
  const svg = add("div").appendChild(
    document.createElementNS("http://www.w3.org/2000/svg", "svg"),
  );
  svg.setAttribute("viewBox", "0 0 64 64");
  Object.assign(svg.style, {
    left: x - size / 2 + "px",
    top: y - size / 2 + "px",
    width: size + "px",
    filter: "drop-shadow(0 30px 50px #a12c0644)",
  });
  svg.innerHTML =
    `<defs>${["#ffc6a3 #ffb185", "#ffa06a #ff8646", "#ff6c2d #e5400a"]
      .map((c, i) => {
        const [a, b] = c.split(" ");
        return `<linearGradient id="g${i}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
      })
      .join("")}</defs>` +
    sheets.map((d, i) => `<path d="${d}" fill="url(#g${i})"/>`).join("");
  const paths = [...svg.querySelectorAll("path")];
  return (s) =>
    paths.forEach((p, i) => {
      const depth = 2 - i,
        k = spring((s - from - depth * 0.1) / 1.1),
        o = spread(s);
      p.style.opacity = clamp((s - from - depth * 0.1) / 0.25);
      p.style.transform = `translate(${depth * o * 3}px, ${(1 - k) * 26 - depth * o * 4}px)`;
    });
}
function app(theme, camera) {
  const w = add("div", "window"),
    f = add("iframe", "", "", w);
  f.style.colorScheme = theme;
  f.src = `/app.html?theme=${theme}&lang=${fr ? "fr" : "en"}&start=${scene === "find" ? "empty" : "full"}`;
  window.app = f;
  const cursor = add(
    "div",
    "",
    `<svg viewBox="0 0 24 24" width="38" style="filter:drop-shadow(0 4px 6px #0006)"><path d="M4 2l15 11.500-6.800.900L8.700 21z" fill="#111" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>`,
    w,
  );
  cursor.style.cssText = "position:absolute;left:0;top:0;opacity:0";
  window.point = (x, y, shown = 1) => {
    cursor.style.opacity = shown;
    cursor.style.transform = `translate(${x}px, ${y}px)`;
  };
  add(
    "div",
    "note",
    t("Real interface, fictional data", "Interface réelle, données fictives"),
  );
  return (s) => {
    const { y, zoom = 1 } = camera(s);
    w.style.transform = `translateY(${y}px) scale(${zoom})`;
  };
}
const enter = (s, y) => y + (1 - out(s / 1.1)) * 900;
const parts = [];
const scenes = {
  open() {
    parts.push(backdrop(false));
    const icons = window.icons.map((p, i) => {
      const e = add(
        "div",
        "",
        `<svg viewBox="0 0 24 24" width="92" fill="${p.color ?? "#fff"}"><path d="${p.path}"/></svg>`,
      );
      e.style.cssText = "position:absolute;left:0;top:0;width:92px;height:92px";
      const a = ((((i * 4) % 15) + 0.4) / 15) * 2 * Math.PI,
        r = i % 2 ? 1 : 0.76;
      return {
        e,
        a,
        x: Math.cos(a) * 850 * r,
        y: 10 + Math.sin(a) * 440 * r,
        d: i * 0.05,
      };
    });
    parts.push((s) => {
      const pull = clamp((s - 3.5) / 1.15) ** 3;
      for (const { e, a, x, y, d } of icons) {
        const k = spring((s - 0.1 - d) / 1);
        const px = x * (1 - pull) + Math.sin(s * 0.9 + a) * 16 * (1 - pull),
          py = y * (1 - pull) + Math.cos(s * 0.8 + a * 2) * 16 * (1 - pull);
        const turn = pull * 1.6;
        e.style.transform = `translate(${960 - 46 + px * Math.cos(turn) - py * Math.sin(turn)}px, ${500 - 46 + px * Math.sin(turn) + py * Math.cos(turn)}px) scale(${k * (1 - pull * 0.85)}) rotate(${pull * 160}deg)`;
        e.style.opacity = clamp(k) * (1 - clamp((pull - 0.8) / 0.2));
      }
    });
    parts.push(
      text(t("Your life is scattered", "Votre vie est éparpillée"), {
        from: 0.7,
        to: 3.4,
        top: 405,
      }),
      text(t("across 15 apps.", "dans 15 applis."), {
        from: 1.3,
        to: 3.4,
        top: 510,
      }),
      logo(960, 430, 360, 4.6, (s) => (1 - both((s - 5.2) / 1.2)) * 1.4),
      text("Dayfold", { from: 5.3, top: 660 }),
      text(
        t(
          "One private archive. On your computer.",
          "Une seule archive privée. Sur votre ordinateur.",
        ),
        { from: 5.7, top: 790, small: true },
      ),
    );
  },
  find() {
    parts.push(backdrop(true));
    parts.push(
      app("light", (s) => ({
        y: enter(s, 215),
        zoom: 1 + 0.13 * both((s - 0.7) / 1),
      })),
    );
    parts.push(
      text(t("It finds your exports.", "Il trouve vos exports."), {
        from: 0.15,
        to: 3.3,
        top: 72,
      }),
    );
    parts.push(
      text(t("And reads them all at once.", "Et les lit tous d’un coup."), {
        from: 3.6,
        top: 72,
      }),
    );
  },
  days() {
    parts.push(backdrop(true));
    parts.push(
      app("light", (s) => ({
        y: enter(s, 225),
        zoom: 1.06 + 0.04 * (s / 4.8),
      })),
    );
    parts.push(
      text(t("See every single day.", "Revoyez chaque journée."), {
        from: 0.15,
        top: 72,
      }),
    );
  },
  search() {
    parts.push(backdrop(false));
    parts.push(
      app("dark", (s) => ({
        y: enter(s, 225),
        zoom: 1 + 0.05 * both((s - 0.6) / 2),
      })),
    );
    parts.push(
      text(t("Find any message.", "Retrouvez n’importe quel message."), {
        from: 0.15,
        top: 72,
      }),
    );
  },
  people() {
    parts.push(backdrop(false));
    parts.push(
      app("dark", (s) => ({ y: enter(s, 225), zoom: 1.1 + 0.05 * (s / 7.2) })),
    );
    parts.push(
      text(
        t("Who matters. Who went quiet.", "Vos proches. Vos perdus de vue."),
        { from: 0.15, to: 3.3, top: 72 },
      ),
    );
    parts.push(
      text(
        t(
          "And the secrets you left behind.",
          "Et les secrets laissés traîner.",
        ),
        { from: 3.6, top: 72 },
      ),
    );
  },
  local() {
    parts.push(backdrop(false));
    [
      t("No account.", "Sans compte."),
      t("No cloud.", "Sans cloud."),
      t("Encrypted on your computer.", "Chiffré sur votre ordinateur."),
    ].forEach((x, i) =>
      parts.push(text(x, { from: 0.1 + i * 1.2, top: 340 + i * 135 })),
    );
  },
  end() {
    parts.push(backdrop(true));
    parts.push(
      logo(960, 330, 330, 0.05, (s) => 0.9 * (1 - both((s - 0.7) / 1.2))),
      text("Dayfold", { from: 0.5, top: 540 }),
      text(t("Free and open source.", "Gratuit et open source."), {
        from: 0.95,
        top: 680,
        small: true,
      }),
      text(params.get("link"), { from: 1.4, top: 745, small: true }),
    );
  },
};
fetch("/icons.json")
  .then((r) => r.json())
  .then((icons) => {
    window.icons = icons;
    scenes[scene]();
    const shade = add("div");
    shade.style.cssText = "position:absolute;inset:0;background:#0b0b0e";
    window.draw = (s, length) => {
      // Focus inside the app must not move the camera.
      scrollTo(0, 0);
      document.body.scrollTo(0, 0);
      parts.forEach((p) => p(s));
      shade.style.opacity =
        scene === "open"
          ? 1 - clamp(s / 0.4)
          : scene === "end"
            ? clamp((s - length + 0.6) / 0.5)
            : 0;
    };
    window.draw(0, 9);
    window.ready = true;
  });

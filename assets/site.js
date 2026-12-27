const one = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const views = {
  overview: [
    "See your year across all three platforms.",
    "Retrouvez votre année sur les trois plateformes.",
  ],
  search: [
    "Find a message, a track, or a link and open it in context.",
    "Retrouvez un message, un titre ou un lien dans son contexte.",
  ],
  timeline: [
    "Walk back through your archive, one day at a time.",
    "Remontez le fil de vos archives, jour après jour.",
  ],
  wrapped: [
    "Choose the numbers for your yearly card. Names and messages stay private.",
    "Choisissez les chiffres de votre bilan. Les noms et les messages restent privés.",
  ],
};
const language = one(".locale select");
const shot = one("#shot");
const modal = one("dialog");
let view = "overview";
function display(key) {
  const fr = language.value === "fr";
  view = key;
  for (const btn of all("[data-view]")) {
    const chosen = key === btn.dataset.view;
    btn.setAttribute("aria-pressed", String(chosen));
    if (chosen) shot.alt = "Dayfold · " + btn.textContent;
  }
  const suffix = fr ? (key === "overview" ? "-fr-light" : "-fr") : "";
  shot.src = "./docs/screenshots/" + key + suffix + ".png";
  one(".caption").textContent = views[key][Number(fr)];
}
const text = all("[data-fr]").map((e) => [e, e.textContent]);
const labels = all("[data-label]").map((e) => [
  e,
  e.getAttribute("aria-label"),
]);
function translate(lang) {
  const fr = lang === "fr";
  language.value = lang;
  document.documentElement.lang = lang;
  document.title = fr
    ? "Dayfold — Votre vie numérique vous appartient."
    : "Dayfold — Your digital life belongs to you.";
  for (const [e, en] of text) e.textContent = fr ? e.dataset.fr : en;
  for (const [e, en] of labels)
    e.setAttribute("aria-label", fr ? e.dataset.label : en);
  const docs = one("#repo");
  if (docs.getAttribute("href").startsWith("./")) {
    const ext = docs.getAttribute("href").endsWith(".html") ? "html" : "md";
    docs.href = (fr ? "./docs/fr." : "./README.") + ext;
  }
  for (const a of all(".demo")) a.hash = lang;
  display(view);
}
language.onchange = () => {
  translate(language.value);
  localStorage.lang = language.value;
};
translate(
  (localStorage.lang || navigator.language).startsWith("fr") ? "fr" : "en",
);
for (const btn of all("[data-view]"))
  btn.onclick = () => display(btn.dataset.view);
one(".enlarge").onclick = () => {
  const large = one("dialog img");
  large.src = shot.src;
  large.alt = shot.alt;
  modal.showModal();
};
modal.onclick = () => modal.close();
const menu = one("#menu");
function toggle(open) {
  menu.setAttribute("aria-expanded", String(open));
  one("#links").classList.toggle("open", open);
}
menu.onclick = () => toggle(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggle(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    toggle(false);
    menu.focus();
  }
});
for (const link of all('a[href="#download"]'))
  link.onclick = () => {
    one("#download").open = true;
  };

import { marked } from "marked";
import {
  readFile,
  writeFile,
  copyFile,
  mkdir,
  cp,
  readdir,
} from "node:fs/promises";
// Render only the project's own documentation during the build. No imported data is accepted.
export async function guides(out) {
  const root = [
    "README",
    "SECURITY",
    "CONTRIBUTING",
    "CHANGELOG",
    "CODE_OF_CONDUCT",
  ].map((name) => name + ".md");
  const docs = (await readdir("docs"))
    .filter((file) => file.endsWith(".md"))
    .map((file) => "docs/" + file);
  await mkdir(out + "src-tauri/src/connectors", { recursive: true });
  await copyFile("src-tauri/NOTICES.txt", out + "src-tauri/NOTICES.txt");
  await cp("src-tauri/src/connectors", out + "src-tauri/src/connectors", {
    recursive: true,
  });
  await cp("fixtures", out + "fixtures", { recursive: true });
  const fixtures = (await readdir("fixtures")).filter((f) =>
    f.endsWith(".json"),
  );
  for (const file of [...root, ...docs]) {
    const fr = file === "docs/fr.md";
    const base = file.startsWith("docs/") ? "../" : "./";
    const raw = await readFile(file, "utf8");
    const title = raw.match(/^# (.+)$/m)?.[1] ?? "Dayfold";
    const content = marked
      .parse(raw.replace(/^<img src="assets\/icon.svg".*?>/, ""))
      .replace(/href="([^":]+)\.md"/g, 'href="$1.html"')
      .replace(
        '<a href="../fixtures">fixtures</a>',
        "fixtures (" +
          fixtures
            .map(
              (f) => '<a download href="../fixtures/' + f + '">' + f + "</a>",
            )
            .join(", ") +
          ")",
      );
    const html = `<!doctype html>
   <html lang="${fr ? "fr" : "en"}"><head>
   <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
   <title>${title} · Dayfold</title>
   <link rel="icon" href="${base}assets/icon.svg">
   <link rel="stylesheet" href="${base}assets/site.css">
   </head><body>
   <header><div class="wrap bar">
    <a class="brand" href="${base}index.html"><img width="34" height="34" src="${base}assets/icon.svg" alt="">Dayfold</a>
    <a class="textlink" href="${base}demo.html">${fr ? "Essayer la démo" : "Try the demo"} →</a>
   </div></header>
   <main class="guide">${content}</main>
   <footer class="wrap"><a href="${base}index.html">← Dayfold</a><a href="${base}README.html">English</a><a href="${base}docs/fr.html">Français</a></footer>
   </body></html>`;
    await writeFile(out + file.replace(/\.md$/, ".html"), html);
  }
}

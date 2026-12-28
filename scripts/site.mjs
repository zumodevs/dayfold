import { build } from "vite";
import { guides } from "./guides.mjs";
import { readFile, writeFile, mkdir, copyFile, cp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
const out = "site-dist/";
const installer = "Dayfold_0.4.2_x64-setup.exe";
const local = "src-tauri/target/release/bundle/nsis/" + installer;
const font =
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
await mkdir(out + "assets", { recursive: true });
for (const file of [
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "LICENSE",
  "CHANGELOG.md",
])
  await copyFile(file, out + file);
await cp("assets", out + "assets", { recursive: true });
await cp("docs", out + "docs", { recursive: true });
await copyFile(font, out + "assets/inter.woff2");
await copyFile(
  "node_modules/@fontsource-variable/inter/LICENSE",
  out + "assets/Inter-LICENSE.txt",
);
await copyFile("src-tauri/NOTICES.txt", out + "NOTICES.txt");
const cssSource = await readFile("assets/site.css", "utf8");
await writeFile(
  out + "assets/site.css",
  cssSource.replaceAll("../" + font, "./inter.woff2"),
);
let site = (await readFile("site.html", "utf8")).replaceAll(
  'href="./index.html"',
  'href="./demo.html"',
);
if (existsSync(local)) {
  await copyFile(local, out + installer);
  const checksum = createHash("sha256")
    .update(await readFile(local))
    .digest("hex");
  await writeFile(out + "SHA256SUMS.txt", checksum + "  " + installer + "\n");
  site = site
    .replaceAll(
      'data-install href="#download"',
      'data-install download href="./' + installer + '"',
    )
    .replace(
      'class="textlink checksum" hidden href="#download"',
      'class="textlink checksum" href="./SHA256SUMS.txt"',
    );
} else {
  site = site
    .replace("Download for Windows", "Windows setup guide")
    .replace("Télécharger pour Windows", "Guide Windows")
    .replace('data-fr="Télécharger">Download', 'data-fr="Installation">Setup');
}
await guides(out);
site = site.replaceAll('.md"', '.html"');
await writeFile(out + "index.html", site);
await writeFile(out + "site.html", site);
// Inline the offline demo, including the JS module, artwork and font, for file:// use.
const result = await build({
  build: {
    write: false,
    assetsInlineLimit: 100000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const js = result.output.find((f) => f.type === "chunk").code;
const css = result.output.find((f) => f.fileName.endsWith(".css")).source;
const inlineImage = async (path, mime) =>
  "data:image/" +
  mime +
  ";base64," +
  (await readFile("public/" + path)).toString("base64");
const inlineIcon = await inlineImage("icon.svg", "svg+xml");
let demo = (await readFile("index.html", "utf8"))
  .replace("/icon.svg", inlineIcon)
  .replace("</head>", () => "<style>" + css + "</style></head>")
  .replace(
    /<script type="module" src="[^"]+"><\/script>/,
    () =>
      '<script type="module">if(["#fr","#en"].includes(location.hash))localStorage.lang=location.hash.slice(1);' +
      js
        .replaceAll("</script", "<\\/script")
        .replaceAll("./icon.svg", inlineIcon) +
      "</script>",
  );
await writeFile(out + "demo.html", demo);

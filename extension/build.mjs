import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwindcss from "@tailwindcss/postcss";

const extensionDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.dirname(extensionDir);
const srcDir = path.join(extensionDir, "src");
const distDir = path.join(extensionDir, "dist");
const generatedDir = path.join(srcDir, "generated");

const isDev = process.argv.includes("--dev");
const PRODUCTION_URL = "https://www.kliboard.online";
const DEV_URL = "http://localhost:3000";
const baseUrl = isDev ? DEV_URL : PRODUCTION_URL;

const ICON_NAMES = [
  "arrow-left-right",
  "check",
  "chevron-right",
  "clipboard-paste",
  "copy",
  "external-link",
  "file-text",
  "folder-open",
  "key-round",
  "loader-circle",
  "lock",
];

function readIconMarkup(name) {
  const file = path.join(rootDir, "node_modules", "lucide-react", "dist", "esm", "icons", `${name}.js`);
  const match = readFileSync(file, "utf8").match(/const __iconNode = (\[[\s\S]*?\]);\s*const /);
  if (!match) throw new Error(`Could not read lucide icon "${name}"`);
  const nodes = new Function(`return ${match[1]};`)();
  return nodes
    .map(([tag, attrs]) => {
      const attributes = Object.entries(attrs)
        .filter(([key]) => key !== "key")
        .map(([key, value]) => `${key}="${value}"`)
        .join(" ");
      return `<${tag} ${attributes}/>`;
    })
    .join("");
}

function writeGeneratedSources() {
  mkdirSync(generatedDir, { recursive: true });
  const icons = Object.fromEntries(ICON_NAMES.map((name) => [name, readIconMarkup(name)]));
  writeFileSync(
    path.join(generatedDir, "icons.ts"),
    `export const ICONS = ${JSON.stringify(icons, null, 2)} as const;\n\nexport type IconName = keyof typeof ICONS;\n`
  );
  writeFileSync(
    path.join(generatedDir, "env.ts"),
    `export const BASE_URL = ${JSON.stringify(baseUrl)};\n`
  );
}

function compileTypeScript() {
  execFileSync(
    process.execPath,
    [path.join(rootDir, "node_modules", "typescript", "bin", "tsc"), "-p", path.join(extensionDir, "tsconfig.json")],
    { stdio: "inherit" }
  );
}

async function compileStyles() {
  const from = path.join(srcDir, "popup.css");
  const to = path.join(distDir, "popup.css");
  const result = await postcss([tailwindcss({ base: extensionDir })]).process(readFileSync(from, "utf8"), {
    from,
    to,
  });
  writeFileSync(to, result.css);
}

function copyStaticFiles() {
  for (const file of ["popup.html", "offscreen.html"]) {
    cpSync(path.join(extensionDir, file), path.join(distDir, file));
  }
  for (const folder of ["icons", "fonts"]) {
    cpSync(path.join(extensionDir, folder), path.join(distDir, folder), { recursive: true });
  }
  const manifest = JSON.parse(readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
  if (isDev) {
    manifest.name = `${manifest.name} (dev)`;
    manifest.host_permissions = [`${DEV_URL}/*`];
  }
  writeFileSync(path.join(distDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
writeGeneratedSources();
compileTypeScript();
await compileStyles();
copyStaticFiles();
console.log(`Built the extension for ${baseUrl} in ${path.relative(rootDir, distDir)}`);

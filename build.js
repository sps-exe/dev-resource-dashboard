// Puts the page, style and code into one file, so a browser can never mix an old page with new code.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const hash = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

function put(page, old, text) {
    if (page.split(old).length !== 2) throw new Error("Expected exactly one: " + old);
    return page.replace(old, () => text);
}

export function buildPage() {
    let style = "\n" + read("style.css");
    let script = "\n" + read("repos.js").replace(/^export /gm, "") + read("app.js").replace(/^import .*\n/, "");
    if (/^(import|export) /m.test(script)) throw new Error("An import or export is left in the script");

    let page = read("index.html");
    page = put(page, '<link rel="stylesheet" href="style.css">', `<style>${style}</style>`);
    page = put(page, '<script type="module" src="app.js"></script>', `<script type="module">${script}</script>`);
    page = put(page, "script-src 'self'", "script-src " + hash(script));
    return put(page, "style-src 'self'", "style-src " + hash(style));
}

// The first version loaded app.js. A browser that still holds that old page asks for it here and is sent to the new page, once.
export const oldPage = `if (!sessionStorage.devpulse_updated) {
    sessionStorage.devpulse_updated = "yes";
    location.reload();
}
`;

if (process.argv[2] === "write") {
    mkdirSync("dist", { recursive: true });
    writeFileSync("dist/index.html", buildPage());
    writeFileSync("dist/app.js", oldPage);
    cpSync("fonts", "dist/fonts", { recursive: true });
}

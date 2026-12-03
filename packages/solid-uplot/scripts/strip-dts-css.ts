/// <reference types="bun" />
/**
 * Removes stylesheet side-effect imports (`import "uplot/dist/uPlot.min.css";`) from the
 * emitted declarations. tsc keeps them in `.d.ts` files, where they carry no types, and
 * TypeScript 6 reports an unresolvable side-effect import (TS2882) in every consumer that
 * type-checks libraries (`skipLibCheck: false`). The JS builds keep the import.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";

const DIST = "dist";
const CSS_IMPORT = /^import\s+["'][^"']+\.css["'];?\n/gm;

let stripped = 0;
for (const file of await readdir(DIST, { recursive: true })) {
  if (!file.endsWith(".d.ts") || file.startsWith("source/") || file.startsWith("jsr/")) continue;
  const code = await readFile(`${DIST}/${file}`, "utf8");
  const next = code.replace(CSS_IMPORT, () => {
    stripped++;
    return "";
  });
  if (next !== code) await writeFile(`${DIST}/${file}`, next);
}

console.log(`strip-dts-css: removed ${stripped} stylesheet import(s) from declarations`);

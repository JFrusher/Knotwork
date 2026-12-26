import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const shipped = join(dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "wasm");

test.each(["jbig2_nowasm_fallback.js", "openjpeg_nowasm_fallback.js"])("the copy of %s that is served is the installed one", (name) => {
  expect(readFileSync(join(process.cwd(), "public/pdfjs", name), "utf8") === readFileSync(join(shipped, name), "utf8")).toBe(true);
});

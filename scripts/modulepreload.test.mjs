import { describe, expect, it } from "vitest";
import { addPreloads, chunkImports } from "./modulepreload.mjs";

describe("chunkImports", () => {
  it("finds static imports and re-exports but leaves import() lazy", () => {
    const code =
      'import{r as e,t}from"./covered.A1.js";import"./side.B2.js";' +
      'export{x as y}from"./more.C3.js";export*from"./all.D4.js";' +
      'const m=()=>import("./lazy.E5.js");' +
      '__vitePreload(()=>import("./three.F6.js"),[]);';
    expect(chunkImports(code)).toEqual([
      "covered.A1.js",
      "side.B2.js",
      "more.C3.js",
      "all.D4.js",
    ]);
  });
});

describe("addPreloads", () => {
  const graph = {
    "page.js": ["a.js", "b.js"],
    "a.js": ["c.js"],
    "b.js": ["c.js", "shared.js"],
    "c.js": ["d.js"],
    "shared.js": [],
    "d.js": [],
  };
  const importsOf = (name) => graph[name] ?? [];

  it("lists every script the page's scripts import, once, in the head", () => {
    const html =
      '<html><head><title>x</title></head><body><script type="module" src="/_astro/page.js"></script><script type="module" src="/_astro/shared.js"></script></body></html>';
    const out = addPreloads(html, importsOf);
    const head = out.slice(0, out.indexOf("</head>"));
    const listed = [
      ...head.matchAll(/modulepreload" href="\/_astro\/([^"]+)"/g),
    ].map((m) => m[1]);
    expect(listed).toEqual(["a.js", "b.js", "c.js", "d.js"]);
  });

  it("leaves a page without module scripts alone", () => {
    const html = "<html><head></head><body><p>hi</p></body></html>";
    expect(addPreloads(html, importsOf)).toBe(html);
  });
});

import { describe, expect, it } from "vitest";
import { addChunkRefs, addPreloads, chunkImports } from "./modulepreload.mjs";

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

describe("addChunkRefs", () => {
  it("points a lazy chunk's name at its built address, only when it's one file", () => {
    const files = [
      "camera3d.DR1exj4V.js",
      "camera3d.DR1exj4V.js.map",
      "three.A.js",
      "gl.B.js",
      "gl.C.js",
    ];
    expect(addChunkRefs('<div data-cam data-chunk="camera3d">', files)).toBe(
      '<div data-cam data-chunk="/_astro/camera3d.DR1exj4V.js">',
    );
    // Two by that name, or none: left as it was, and the page's script
    // falls back to loading it when it's needed.
    expect(addChunkRefs('<i data-chunk="gl">', files)).toBe(
      '<i data-chunk="gl">',
    );
    expect(addChunkRefs('<i data-chunk="nope">', files)).toBe(
      '<i data-chunk="nope">',
    );
  });
});

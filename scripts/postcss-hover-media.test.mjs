import postcss from "postcss";
import { describe, expect, it } from "vitest";
import hoverMedia from "./postcss-hover-media.mjs";

const run = (css) =>
  postcss([hoverMedia()])
    .process(css, { from: undefined })
    .css.replace(/\s*([{}])\s*/g, " $1 ")
    .replace(/\s+/g, " ")
    .trim();

describe("hoverMedia", () => {
  it("puts a hover rule behind a hover media query", () => {
    expect(run(".btn:hover { color: red; }")).toBe(
      "@media (hover: hover) { .btn:hover { color: red; } }",
    );
  });

  it("keeps the other selectors of a mixed rule where they were", () => {
    expect(
      run(".a { x: 0 } .a:hover, .a:focus-visible { color: red; } .b { y: 1 }"),
    ).toBe(
      ".a { x: 0 } .a:focus-visible { color: red; } @media (hover: hover) { .a:hover { color: red; } } .b { y: 1 }",
    );
  });

  it("leaves rules already under a hover query alone", () => {
    const css =
      "@media (hover: hover) and (pointer: fine) { .card:hover { opacity: 1; } }";
    expect(run(css)).toBe(css);
  });

  it("wraps hover rules inside other media queries", () => {
    expect(run("@media (min-width: 900px) { .x:hover { a: b; } }")).toBe(
      "@media (min-width: 900px) { @media (hover: hover) { .x:hover { a: b; } } }",
    );
  });

  it("leaves rules without hover alone", () => {
    const css = ".a:focus-visible, .a[aria-checked=true] { color: red; }";
    expect(run(css)).toBe(css);
  });

  it("reads Tailwind's escaped class names as names, not hovers", () => {
    const css = ".hover\\:underline:focus { a: b; }";
    expect(run(css)).toBe(css);
    expect(run(".hover\\:underline:hover { a: b; }")).toBe(
      "@media (hover: hover) { .hover\\:underline:hover { a: b; } }",
    );
  });
});

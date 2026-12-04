import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/* Static Web Apps refuses to deploy a config with two rules for the same
   route, and it counts "/about" and "/about/" as the same one. Nothing local
   catches that, so a deploy failed on it (2026-11-05). */
const config = JSON.parse(
  readFileSync(new URL("../staticwebapp.config.json", import.meta.url), "utf8"),
);

describe("staticwebapp.config.json", () => {
  it("has no two routes that differ only by a trailing slash or case", () => {
    const seen = new Map();
    for (const rule of config.routes ?? []) {
      const key = rule.route.toLowerCase().replace(/\/+$/, "") || "/";
      expect(seen.get(key), `${rule.route} repeats ${seen.get(key)}`).toBe(
        undefined,
      );
      seen.set(key, rule.route);
    }
  });

  it("sends About me's short addresses to About me, and the resume's to the front door", () => {
    // The resume came off the site on 2026-12-04, and About me came back that
    // day as the page under the title screen. Links already handed out (old
    // resume PDFs, LinkedIn) still land somewhere.
    const target = (route) =>
      config.routes.find((rule) => rule.route === route)?.redirect;
    for (const route of ["/about", "/work", "/contact"]) {
      expect(target(route), route).toBe("/#about");
    }
    for (const route of ["/resume", "/cv", "/Truman-Brown-Resume.pdf"]) {
      expect(target(route), route).toBe("/");
    }
    expect(config.routes.some((rule) => rule.rewrite === "/api/resume")).toBe(
      false,
    );
  });
});

/**
 * Puts every :hover selector behind @media (hover: hover), so hover looks
 * only show on a mouse or trackpad.
 *
 * A phone has no hover, but browsers treat a tap as one that lasts until the
 * next tap somewhere else, so a tapped button kept its hover colour and read
 * as selected, and a session card's sheets stayed spread on coming back to
 * the archive. 64 of the site's 72 hover rules did that (2026-12-17).
 *
 * A rule with other selectors beside the hover one (`.a:hover, .a:focus-visible`)
 * is split, so focus and the rest still apply everywhere. Rules already
 * inside a media query about hover are left as they are.
 *
 * Runs at build after Tailwind (astro.config.mjs), on Tailwind's utilities,
 * global.css and every component's styles.
 */
const ABOUT_HOVER = /\(\s*(?:any-)?hover\s*:/;
/** A real :hover, not one inside an escaped class name (`.hover\:x`). */
const HOVER = /(?:^|[^\\]):hover(?![\w-])/;

function underHoverQuery(rule) {
  for (let node = rule.parent; node && node.type !== "root"; node = node.parent)
    if (
      node.type === "atrule" &&
      node.name === "media" &&
      ABOUT_HOVER.test(node.params)
    )
      return true;
  return false;
}

export default function hoverMedia() {
  return {
    postcssPlugin: "hover-media",
    OnceExit(root, { AtRule }) {
      const rules = [];
      root.walkRules((rule) => {
        if (HOVER.test(rule.selector) && !underHoverQuery(rule))
          rules.push(rule);
      });
      for (const rule of rules) {
        const hover = rule.selectors.filter((s) => HOVER.test(s));
        const rest = rule.selectors.filter((s) => !HOVER.test(s));
        const media = new AtRule({ name: "media", params: "(hover: hover)" });
        media.append(rule.clone({ selectors: hover }));
        if (rest.length) {
          rule.selectors = rest;
          rule.after(media);
        } else {
          rule.replaceWith(media);
        }
      }
    },
  };
}
hoverMedia.postcss = true;

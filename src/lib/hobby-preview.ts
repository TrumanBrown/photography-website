const PLATES = Object.keys(import.meta.glob("/src/assets/plates/*-card.webp"));

/** The link preview of a hobby's page: its own stipple drawing (src/pages/og/[slug].jpg.ts). */
export function hobbyPreview(slug: string, title: string) {
  return PLATES.includes(`/src/assets/plates/${slug}-card.webp`)
    ? { ogImage: `/og/${slug}.jpg`, ogImageAlt: `${title}, drawn in ink dots` }
    : {};
}

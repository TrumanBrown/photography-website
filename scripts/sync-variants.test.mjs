import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { existingSizes, rewriteAstroRefs, walkAndRewrite } from './sync-variants.mjs';

const BLOB = 'https://example.blob.core.windows.net/variants/';
const files = ['DSC00484.D0sZrV9Z_ZQkrNW.webp', 'kelp.CGbFu5hM_ZdO5pD.jpeg'];

describe('rewriteAstroRefs', () => {
  it('rewrites a plain src', () => {
    expect(
      rewriteAstroRefs('<img src="/_astro/DSC00484.D0sZrV9Z_ZQkrNW.webp">', files, BLOB),
    ).toBe(`<img src="${BLOB}DSC00484.D0sZrV9Z_ZQkrNW.webp">`);
  });

  it('rewrites every entry in a srcset', () => {
    const html =
      '<img srcset="/_astro/DSC00484.D0sZrV9Z_ZQkrNW.webp 900w, /_astro/kelp.CGbFu5hM_ZdO5pD.jpeg 1600w">';
    const out = rewriteAstroRefs(html, files, BLOB);
    expect(out).not.toContain('/_astro/');
    expect(out).toContain(`${BLOB}DSC00484.D0sZrV9Z_ZQkrNW.webp 900w`);
    expect(out).toContain(`${BLOB}kelp.CGbFu5hM_ZdO5pD.jpeg 1600w`);
  });

  it('rewrites URLs inside an attribute holding escaped JSON', () => {
    // This is the shape the rotating lead photograph emits. The old pattern ran
    // past the filename into `&#34;` and left the reference untouched.
    const html =
      '<section data-lead="[{&#34;src&#34;:&#34;/_astro/DSC00484.D0sZrV9Z_ZQkrNW.webp&#34;,&#34;n&#34;:1}]">';
    const out = rewriteAstroRefs(html, files, BLOB);
    expect(out).toContain(`${BLOB}DSC00484.D0sZrV9Z_ZQkrNW.webp&#34;`);
    expect(out).not.toContain('/_astro/');
  });

  it('rewrites a CSS url()', () => {
    expect(rewriteAstroRefs('a{background:url(/_astro/kelp.CGbFu5hM_ZdO5pD.jpeg)}', files, BLOB))
      .toBe(`a{background:url(${BLOB}kelp.CGbFu5hM_ZdO5pD.jpeg)}`);
  });

  it('leaves references it has not uploaded alone', () => {
    const html = '<img src="/_astro/not-uploaded.abc123.webp">';
    expect(rewriteAstroRefs(html, files, BLOB)).toBe(html);
  });

  it('leaves non-image assets alone', () => {
    const html = '<script src="/_astro/client.DEf456.js"></script>';
    expect(rewriteAstroRefs(html, files, BLOB)).toBe(html);
  });
});

describe('walkAndRewrite', () => {
  // The search index lists every photo's copies, and they're deleted from the
  // deploy once Blob has them: left alone, every result would be a 404.
  it("rewrites the archive's search index as well as the pages", async () => {
    const dist = await mkdtemp(join(tmpdir(), 'dist-'));
    try {
      await mkdir(join(dist, 'photographs'));
      const index = join(dist, 'photographs', 'photos.json');
      const script = join(dist, 'page.js');
      await writeFile(index, JSON.stringify({ src: [`/_astro/${files[0]}`] }));
      await writeFile(script, `"/_astro/${files[0]}"`);
      await walkAndRewrite(dist, files, () => {}, BLOB);
      expect(JSON.parse(await readFile(index, 'utf8'))).toEqual({
        src: [`${BLOB}${files[0]}`],
      });
      expect(await readFile(script, 'utf8')).toBe(`"/_astro/${files[0]}"`);
    } finally {
      await rm(dist, { recursive: true, force: true });
    }
  });
});

describe('existingSizes', () => {
  it("reads the images' sizes in one listing and leaves the thumbnail folders out", async () => {
    const container = {
      async *listBlobsByHierarchy(delimiter) {
        expect(delimiter).toBe('/');
        yield { kind: 'prefix', name: 'thumbs/' };
        yield { kind: 'blob', name: files[0], properties: { contentLength: 120 } };
      },
    };
    expect(await existingSizes(container)).toEqual(new Map([[files[0], 120]]));
  });
});

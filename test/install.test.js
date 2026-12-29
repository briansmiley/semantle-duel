import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const asset = (path) => new URL(`../public${path}`, import.meta.url);
const page = await readFile(asset("/index.html"), "utf8");
const href = (rel) => page.match(new RegExp(`<link rel="${rel}" href="([^"]+)"`))[1];
const manifest = JSON.parse(await readFile(asset(href("manifest")), "utf8"));

test("the browser bar follows the paper in both modes, including on the offline page", async () => {
  const offline = await readFile(asset("/sw.js"), "utf8");
  const [light, dark] = [...page.matchAll(/--paper:\s*(#[\da-f]+)/gi)].map((m) => m[1]);
  for (const [scheme, color] of [["light", light], ["dark", dark]]) {
    const tag = `<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${color}">`;
    assert.ok(page.includes(tag));
    assert.ok(offline.includes(tag));
  }
  assert.equal(manifest.theme_color, light);
  assert.equal(manifest.background_color, light);
});

test("the installed app opens at home and its icons have the advertised dimensions", async () => {
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.display, "standalone");
  for (const size of [180, 192, 512]) {
    const src = size === 180 ? href("apple-touch-icon") : manifest.icons.find((i) => i.sizes === `${size}x${size}`).src;
    const png = await readFile(asset(src));
    // PNG's IHDR starts with the width and height.
    assert.equal(png.toString("ascii", 12, 16), "IHDR");
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

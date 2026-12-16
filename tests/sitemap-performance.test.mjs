import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function loadSitemap(get, clock) {
  const source = readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  const dependencies = {
    "@/lib/api": { apiServerGet: get },
    "@/lib/site": { site: { origin: "https://handloomer.com" } },
    "@/lib/products": { createProductSlug: (name, sku) => name + "-" + sku }
  };
  new Function("exports", "require", "Date", outputText)(exports, key => dependencies[key], clock);
  return exports.default;
}

test("sitemap coalesces builds, expires and never caches failures or looping cursors", async () => {
  let now = 0, queries = 0;
  const cursor = "a".repeat(24);
  const sitemap = loadSitemap(async path => {
    if (path === "/api/category/allcategory") return { categories: [] };
    if (path === "/api/marketing-collections") return { data: [] };
    if (path === "/api/blog/allblogs") return { blogs: [] };
    assert.match(path, /^\/api\/product\/sitemap-keys/);
    queries++;
    if (queries === 1) throw new Error("offline");
    const last = path.endsWith(cursor);
    return { items: [{ name: "linen", sku: last ? "B" : "A" }], next: last && queries > 3 ? null : cursor };
  }, { now: () => now });
  await assert.rejects(sitemap(), /offline/);
  await assert.rejects(sitemap(), /Invalid product sitemap/);
  const [first, second] = await Promise.all([sitemap(), sitemap()]);
  assert.equal(first, second);
  assert.equal(first.filter(row => row.url.includes("/product/")).length, 2);
  now = 59999;
  assert.equal(await sitemap(), first);
  assert.equal(queries, 5);
  now++;
  assert.notEqual(await sitemap(), first);
  assert.equal(queries, 7);
});

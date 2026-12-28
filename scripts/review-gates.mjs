// The manifest is an editorial input. Never derive the expected set from the route being checked.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { posix } from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import ts from 'typescript';

const read = (name) => fs.readFileSync(name, 'utf8');
export const manifest = JSON.parse(read('docs/reviewed-routes.json'));
export const reviewed = Object.values(manifest.reviewed).flat().sort();
const sorted = (items) => [...items].sort();
export const digest = (s) => createHash('sha256').update(s.replace(/\r\n/g, '\n')).digest('hex');
export function verifyScope(articles) {
  const actual = [...articles.values()].filter((a) => a.published !== false);
  assert.deepEqual(sorted(articles.keys()), sorted([...reviewed, ...manifest.excluded]), 'all manuscript paths');
  assert.deepEqual(sorted(actual.map((a) => a.slug)), reviewed, 'reviewed vs public paths');
  assert.deepEqual(sorted([...articles.values()].filter((a) => a.published === false).map((a) => a.slug)),
    sorted(manifest.excluded), 'excluded paths');
  for (const [category, slugs] of Object.entries(manifest.reviewed)) {
    assert.deepEqual(sorted(actual.filter(a => a.category === category).map(a => a.slug)),
      sorted(slugs), category);
  }
}

// Exercise the same TS exports as the article page. No build cache or writable fixture needed.
const localRequire = createRequire(import.meta.url);
const modules = new Map();
export function loadApp(file) {
  if (modules.has(file)) return modules.get(file);
  const source = read(file);
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: file, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  });
  assert.deepEqual(diagnostics, [], file);
  function resolve(id) {
    if (!id.startsWith('@/') && !id.startsWith('.')) return localRequire(id);
    const name = id.startsWith('.') ? posix.join(posix.dirname(file), id) : id.slice(2);
    return loadApp(name + (fs.existsSync(name + '.ts') ? '.ts' : '.tsx'));
  }
  const exports = {};
  new Function('exports', 'require', outputText)(exports, resolve);
  modules.set(file, exports);
  return exports;
}

export function verifyRoutes() {
  const api = loadApp('lib/articles.ts');
  const page = loadApp('app/articles/[slug]/page.tsx');
  const sitemap = loadApp('app/sitemap.ts').default();
  const ArticleList = loadApp('app/articles/page.tsx').default;
  assert.deepEqual(sorted(api.getPublishedArticleSlugs()), reviewed, 'getPublishedArticleSlugs');
  assert.deepEqual(sorted(api.getAllArticles().map(a => a.slug)), reviewed, 'getAllArticles');
  assert.deepEqual(sorted(page.generateStaticParams().map(p => p.slug)), reviewed, 'article parameters');
  const routes = reviewed.map(slug => '/articles/' + slug);
  const paths = sitemap.map(item => new URL(item.url).pathname);
  assert.deepEqual(sorted(paths.filter(p => p.startsWith('/articles/'))), routes, 'article sitemap');
  const html = renderToStaticMarkup(createElement(ArticleList));
  assert.deepEqual(sorted(Array.from(html.matchAll(/<a\b[^>]*\bhref="(\/articles\/[^"]+)"/g), m => m[1])),
    routes, 'rendered article list');
}

export function verifySources() {
  const { ARTICLE_REFERENCES: data, getArticleReferences } = loadApp('lib/article-references.ts');
  assert.deepEqual(sorted(Object.keys(data)), reviewed, 'reference owners');
  const source = ts.createSourceFile('refs.ts', read('lib/article-references.ts'), ts.ScriptTarget.Latest, true);
  const object = source.statements.filter(ts.isVariableStatement)
    .flatMap(s => s.declarationList.declarations).find(d => d.name.getText(source) === 'ARTICLE_REFERENCES').initializer;
  assert.deepEqual(sorted(object.properties.map(p => p.name.text)), reviewed, 'duplicate key or nonliteral entry');
  for (const slug of reviewed) {
    const refs = getArticleReferences(slug);
    assert.ok(Array.isArray(refs) && refs.length, slug + ': no evidence');
    for (const ref of refs) {
      for (const k of ['title','publisher','publishedOrUpdatedAt','checkedAt','url','supports']) {
        assert.ok(typeof ref[k] === 'string' && ref[k].trim(), slug + ': ' + k);
      }
      assert.equal(new URL(ref.url).protocol, 'https:', slug);
      assert.match(ref.checkedAt, /^\d{4}-\d{2}-\d{2}$/, slug);
      assert.equal(new Date(ref.checkedAt).toISOString().slice(0,10), ref.checkedAt);
    }
    assert.equal(digest(JSON.stringify(refs)), manifest.evidence[slug], slug + ': reviewed references changed');
  }
  assert.deepEqual(sorted(Object.keys(manifest.evidence)), reviewed);
}

export function journeyLinks(slug) {
  const Journey = loadApp('components/ArticleJourneyNav.tsx').default;
  const view = renderToStaticMarkup(createElement(Journey, {slug}));
  return Array.from(view.matchAll(/<a\b[^>]*\bhref="\/articles\/([a-z0-9-]+)"/g), m => m[1]);
}

export async function verifyArticlePages() {
  const detail = loadApp('app/articles/[slug]/page.tsx');
  const { getArticle } = loadApp('lib/articles.ts');
  const { getArticleReferences } = loadApp('lib/article-references.ts');
  const found = new Set();
  for (const slug of reviewed) {
    const params = Promise.resolve({slug});
    const meta = await detail.generateMetadata({params});
    assert.equal(meta.alternates.canonical, '/articles/' + slug);
    const html = renderToStaticMarkup(await detail.default({params}));
    const refs = html.match(/<section\b[^>]*aria-labelledby="primary-references"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    assert.ok(refs, slug + ': rendered references');
    const links = Array.from(refs.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g), m => m[1].replaceAll('&amp;', '&'));
    assert.deepEqual(links, getArticleReferences(slug).map(row => row.url), slug + ': rendered evidence');
    for (const [, dest] of html.matchAll(/<a\b[^>]*\bhref="\/articles\/([a-z0-9-]+)(?:[#?][^"]*)?"/g)) {
      assert.ok(reviewed.includes(dest) && slug !== dest, slug + ' -> ' + dest);
      found.add(dest);
    }
  }
  assert.deepEqual(sorted(found), reviewed, 'inbound links from rendered article pages');
  for (const slug of manifest.excluded) {
    await assert.rejects(getArticle(slug), /Article is not published/);
  }
}

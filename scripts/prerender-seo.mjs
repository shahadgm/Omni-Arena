import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROUTE_SEO_CONFIG,
  SITE_URL,
  resolveRouteSeoMeta,
  buildRouteJsonLd
} from '../src/seo/routeMeta.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function buildStaticRootFallback(routePath, meta) {
  const navLinks = [
    ['/', 'Home'],
    ['/live-quiz', 'Live Show Quiz'],
    ['/typing', 'Typing Arena'],
    ['/geography', 'Geography Maps'],
    ['/puzzles', 'Crosswords & Puzzles'],
    ['/strategy', 'Strategy Boards'],
    ['/compare', 'Compare Platforms'],
    ['/guides', 'Guides'],
    ['/leaderboard', 'Standings'],
    ['/about', 'About'],
    ['/privacy', 'Privacy']
  ];

  const navHtml = navLinks
    .map(
      ([href, label]) =>
        `<a href="${href}" style="color: #818cf8; text-decoration: none; margin-right: 1rem;">${escapeHtml(label)}</a>`
    )
    .join('');

  const listHtml = (meta.highlights || [])
    .map(
      (item) =>
        `<li><strong><a href="${escapeAttr(item.href)}" style="color: #38bdf8;">${escapeHtml(item.label)}:</a></strong> ${escapeHtml(item.text)}</li>`
    )
    .join('\n            ');

  return `<div id="root">
      <nav aria-label="Primary navigation" style="padding: 1rem 1.5rem; max-width: 960px; margin: 0 auto; font-size: 0.9rem; border-bottom: 1px solid #1e293b;">
        ${navHtml}
      </nav>
      <header style="padding: 2rem 1.5rem 1.25rem; text-align: center; max-width: 900px; margin: 0 auto;">
        <h1 style="font-size: 2.15rem; font-weight: 800; margin: 0 0 0.75rem 0;">${escapeHtml(meta.h1 || meta.title)}</h1>
        <p style="font-size: 1.08rem; color: #94a3b8; max-width: 740px; margin: 0 auto; line-height: 1.6;">
          ${escapeHtml(meta.lead || meta.description)}
        </p>
      </header>
      <main style="max-width: 900px; margin: 0 auto; padding: 1rem 1.5rem;">
        <section style="margin-bottom: 2rem;">
          <h2 style="font-size: 1.4rem; font-weight: 700;">Featured Modes &amp; Documentation</h2>
          <ul style="line-height: 1.85; color: #cbd5e1;">
            ${listHtml}
          </ul>
        </section>
      </main>
      <footer style="text-align: center; padding: 1.75rem 1rem; color: #64748b; border-top: 1px solid #1e293b;">
        <p>&copy; 2026 Omni Arena (OmniArena) · <a href="${SITE_URL}${routePath === '/' ? '/' : escapeAttr(routePath)}" style="color: #6366f1;">Official Link</a></p>
      </footer>
    </div>`;
}

function replaceMetaTag(html, attrSelector, value) {
  const escaped = escapeAttr(value);
  const regex = new RegExp(`(<meta\\s+[^>]*${attrSelector}[^>]*content=")[^"]*("[^>]*>)`, 'i');
  return html.replace(regex, `$1${escaped}$2`);
}

function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error(`dist/index.html not found at ${templatePath}. Run vite build first.`);
  }
  const baseHtml = fs.readFileSync(templatePath, 'utf8');

  const routePaths = Object.keys(ROUTE_SEO_CONFIG);
  let generatedCount = 0;

  for (const routePath of routePaths) {
    const meta = resolveRouteSeoMeta(routePath);
    const jsonLd = buildRouteJsonLd(routePath, meta);
    const fallbackRoot = buildStaticRootFallback(routePath, meta);

    let outHtml = baseHtml;
    outHtml = outHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(meta.title)}</title>`);
    outHtml = replaceMetaTag(outHtml, 'name="title"', meta.title);
    outHtml = replaceMetaTag(outHtml, 'name="description"', meta.description);
    outHtml = replaceMetaTag(outHtml, 'property="og:title"', meta.title);
    outHtml = replaceMetaTag(outHtml, 'property="og:description"', meta.description);
    outHtml = replaceMetaTag(outHtml, 'property="og:url"', meta.canonical);
    outHtml = replaceMetaTag(outHtml, 'name="twitter:title"', meta.title);
    outHtml = replaceMetaTag(outHtml, 'name="twitter:description"', meta.description);
    outHtml = replaceMetaTag(outHtml, 'name="twitter:url"', meta.canonical);

    outHtml = outHtml.replace(
      /(<link\s+rel="canonical"\s+href=")[^"]*("[^>]*>)/i,
      `$1${escapeAttr(meta.canonical)}$2`
    );

    outHtml = outHtml.replace(
      /<script id="omni-route-jsonld" type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script id="omni-route-jsonld" type="application/ld+json">\n${JSON.stringify(jsonLd)}\n    </script>`
    );

    outHtml = outHtml.replace(
      /<!--ROOT_PRERENDER_START-->[\s\S]*?<!--ROOT_PRERENDER_END-->/i,
      `<!--ROOT_PRERENDER_START-->\n    ${fallbackRoot}\n    <!--ROOT_PRERENDER_END-->`
    );

    if (routePath === '/') {
      fs.writeFileSync(templatePath, outHtml, 'utf8');
    } else {
      const slug = routePath.replace(/^\/+/, '');
      const routeDir = path.join(DIST_DIR, slug);
      fs.mkdirSync(routeDir, { recursive: true });
      fs.writeFileSync(path.join(routeDir, 'index.html'), outHtml, 'utf8');
    }
    generatedCount++;
  }

  console.log(`[prerender-seo] Generated ${generatedCount} route-optimized static HTML entry files in dist/.`);
}

main();

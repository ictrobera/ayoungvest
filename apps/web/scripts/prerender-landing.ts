// Renders the landing page to dist/prerender/landing.html after `vite build` (PP1.14-S05b, D-599).
// Vite loads the page with the app's own aliases and transforms; the HTML is the inside of
// <div id="root">, put there for visitors by functions/index.ts.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const localesDir = resolve(webDir, '../../packages/shared/locales/en');
const out = join(webDir, 'dist/prerender/landing.html');

// What the browser would have: no stored theme, a light colour scheme.
Object.assign(globalThis, {
  window: {
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  },
});

const resources = {
  en: Object.fromEntries(
    readdirSync(localesDir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => [
        file.replace(/\.json$/, ''),
        JSON.parse(readFileSync(join(localesDir, file), 'utf8')) as Record<string, unknown>,
      ]),
  ),
};

const server = await createServer({
  root: webDir,
  configFile: join(webDir, 'vite.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { renderLanding } = (await server.ssrLoadModule('/src/prerender/landing.tsx')) as {
    renderLanding: (r: typeof resources) => string;
  };
  const html = renderLanding(resources);
  if (!html.includes('<h1')) throw new Error('the landing rendered without its heading');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`prerender-landing: wrote dist/prerender/landing.html (${html.length} bytes).`);
} finally {
  await server.close();
}
// Vite can leave watchers behind after close; the work is done.
process.exit(0);

// Builds the browser demo into one self-contained HTML file that opens with a
// double-click (file://). Browsers refuse ES modules from file://, so the app
// is bundled as a classic IIFE script and inlined together with its CSS.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workDir = join(root, 'dist-demo', '.build');
const output = join(root, 'dist-demo', 'ember-tavern-demo.html');

await rm(workDir, { recursive: true, force: true });
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  plugins: [react()],
  base: './',
  build: {
    outDir: workDir,
    emptyOutDir: true,
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    chunkSizeWarningLimit: Number.MAX_SAFE_INTEGER,
    rollupOptions: {
      input: join(root, 'demo.html'),
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
});

let html = await readFile(join(workDir, 'demo.html'), 'utf8');
const assets = join(workDir, 'assets');
const files = await readdir(assets);
const scripts = [];
for (const file of files) {
  const content = await readFile(join(assets, file), 'utf8');
  if (file.endsWith('.css')) {
    html = html.replace(
      new RegExp(`<link[^>]+href="[^"]*${escape(file)}"[^>]*>`),
      () => `<style>\n${content}\n</style>`,
    );
  } else if (file.endsWith('.js')) {
    html = html.replace(new RegExp(`<script[^>]+src="[^"]*${escape(file)}"[^>]*></script>`), '');
    scripts.push(content.replaceAll('</script', '<\\/script'));
  }
}
// A classic script runs immediately, so it goes after #root.
html = html.replace('</body>', () => `<script>\n${scripts.join('\n')}\n</script>\n</body>`);
if (/(?:src|href)="\.?\/?assets\//.test(html)) {
  throw new Error('Demo build still references external assets');
}

await mkdir(dirname(output), { recursive: true });
await writeFile(output, html);
await rm(workDir, { recursive: true, force: true });
process.stdout.write(
  `Single-file demo written to ${output} (${Math.round(html.length / 1024)} KiB)\n`,
);

function escape(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

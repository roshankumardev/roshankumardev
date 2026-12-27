import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const files = (await readdir(new URL('profile/cards/', root))).filter((f) => f.endsWith('.svg'));
let failed = 0;
for (const f of files) {
  // librsvg parses strictly, so a broken SVG throws here.
  try { await sharp(await readFile(new URL(`profile/cards/${f}`, root))).png().toBuffer(); }
  catch (e) { failed++; console.error(`${f}: ${e.message}`); }
}
console.log(`${files.length - failed}/${files.length} SVGs are valid.`);
if (failed) process.exit(1);

// Self-contained preview: both themes at GitHub's README width.
const readme = await readFile(new URL('README.md', root), 'utf8');
const uri = {};
for (const f of files) uri[f] = `data:image/svg+xml;base64,${(await readFile(new URL(`profile/cards/${f}`, root))).toString('base64')}`;
const column = (mode) => `<section class="${mode}">${readme
  .replace(/<picture><source[^>]*><img src="profile\/cards\/([\w-]+)-light\.svg"/g, (_, n) => `<picture><img src="${uri[`${n}-${mode}.svg`]}"`)}</section>`;
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Profile README preview</title>
<style>body{margin:0}section{padding:24px 16px}.light{background:#fff}.dark{background:#0d1117}p{max-width:846px;margin:0 auto 16px;text-align:center}img{max-width:100%}</style>
${column('light')}${column('dark')}`;
await writeFile(new URL('preview.html', root), html);
console.log('Wrote preview.html');

if (process.argv.includes('--serve'))
  createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html))
    .listen(4173, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:4173'));

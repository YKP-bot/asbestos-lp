import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const htmlFile = path.join(root, 'index.html');
const headersFile = path.join(root, '_headers');
const targetDir = path.join(root, 'assets/lp');
const entries = ['estimate.css', 'script.js', 'lp-analytics.js'];
await mkdir(targetDir, { recursive: true });
let html = await readFile(htmlFile, 'utf8');
const hints = [];

// Fingerprint only the LP's assets. Other pages can keep their existing URLs.
for (const name of entries) {
  const { name: stem, ext } = path.parse(name);
  let source = await readFile(path.join(root, name), 'utf8');
  if (ext === '.css') source = source.replace(/url\((["']?)(?:\.\/)?images\//g, 'url($1/images/');
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const file = `${stem}.${hash}${ext}`;
  const url = '/assets/lp/' + file;
  const attr = ext === '.css' ? 'href' : 'src';
  const ref = new RegExp(`(${attr}=")(?:/?(?:assets/lp/)?)${stem}(?:\\.[a-f0-9]{12})?\\${ext}(?:\\?[^"]*)?"`, 'g');
  if ([...html.matchAll(ref)].length !== 1) throw new Error('Expected one LP reference to ' + name);
  html = html.replace(ref, `$1${url}"`);
  await writeFile(path.join(targetDir, file), source);
  if (ext === '.css') hints.push(url);
}
const fontSheet = html.match(/<link rel="stylesheet" href="\/?(fonts\/lp\/type-[a-f0-9]+\.css)"/)?.[1];
if (!fontSheet) throw new Error('Missing LP font stylesheet');
hints.push('/' + fontSheet);
const headers = (await readFile(headersFile, 'utf8'))
  .replace(/# BEGIN LP stylesheet hints[\s\S]*?# END LP stylesheet hints\r?\n?/, '').trimEnd();
const preload = hints.map(url => `<${url}>; rel=preload; as=style`).join(', ');
await writeFile(headersFile, headers + '\n\n# BEGIN LP stylesheet hints\n/\n  Link: ' +
  preload + '\n# END LP stylesheet hints\n');
await writeFile(htmlFile, html);

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const htmlFile = path.join(root, 'index.html');
let html = await readFile(htmlFile, 'utf8');
const sharedPhotos = new Set([...html.matchAll(/<img\b[^>]*\ssrc="(\/asbestos\/assets\/images\/articles\/[\w-]+\.webp)"/g)].map(match => match[1]));

// Ship the presentation and first-screen font data in the same response as the
// HTML. Resolve the remaining font and image URLs relative to their source CSS.
const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?" data-lp-sheet\s*\/?>|<style data-lp-sheet="([^"]+)">[\s\S]*?<\/style>/g)];
if (sheets.length !== 2) throw new Error('Expected the LP font and layout stylesheets');
for (const match of sheets) {
  const source = match[1] || match[2];
  if (source !== 'estimate.css' && !/^fonts\/lp\/type-[a-f0-9]{12}\.css$/.test(source)) {
    throw new Error('Unexpected LP stylesheet: ' + source);
  }
  let css = await readFile(path.join(root, source), 'utf8');
  const directory = path.posix.dirname('/' + source);
  css = css.replace(/url\("((?!data:|[a-z]+:|\/|#)[^"]+)"\)/gi,
    (_, value) => `url("${path.posix.join(directory, value)}")`);
  if (/<\/style/i.test(css)) throw new Error('Unescaped style terminator in ' + source);
  html = html.replace(match[0], () => `<style data-lp-sheet="${source}">\n${css}\n</style>`);
}

// Only the LP uses these immutable URLs. Other pages keep their original paths.
const targetDir = path.join(root, 'assets/lp');
await mkdir(targetDir, { recursive: true });
for (const stem of ['script', 'lp-analytics']) {
  const source = await readFile(path.join(root, stem + '.js'));
  const hash = createHash('sha256').update(source).digest('hex').slice(0, 12);
  const file = `${stem}.${hash}.js`;
  const ref = new RegExp(`src="\\/?(?:assets/lp/)?${stem}(?:\\.[a-f0-9]{12})?\\.js(?:\\?[^"]*)?"`, 'g');
  if ([...html.matchAll(ref)].length !== 1) throw new Error('Expected one LP reference to ' + stem);
  html = html.replace(ref, `src="/assets/lp/${file}"`);
  await writeFile(path.join(targetDir, file), source);
}
await writeFile(htmlFile, html);

// A photograph seen in the guide can also be reused on the LP, at full resolution.
const headersFile = path.join(root, '_headers');
const headers = (await readFile(headersFile, 'utf8'))
  .replace(/# BEGIN LP article photographs[\s\S]*?# END LP article photographs\r?\n?/, '').trimEnd();
const photoRules = [...sharedPhotos].sort().map(url =>
  url + '\n  Cache-Control: public, max-age=3600, stale-while-revalidate=86400');
await writeFile(headersFile, headers + '\n\n# BEGIN LP article photographs\n' +
  photoRules.join('\n\n') + '\n# END LP article photographs\n');

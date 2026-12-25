import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, '..', 'dist');

const indexHtml = path.join(DIST, 'index.html');
if (fs.existsSync(indexHtml)) {
  fs.copyFileSync(indexHtml, path.join(DIST, '404.html'));
}
fs.writeFileSync(path.join(DIST, '.nojekyll'), '', 'utf8');
fs.writeFileSync(path.join(DIST, 'CNAME'), 'monarchcastle.com\n', 'utf8');
console.log('Postbuild SPA ready: 404.html, .nojekyll, CNAME written to dist/');

import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
await rm(resolve(root, 'dist'), { recursive: true, force: true });
await mkdir(resolve(root, 'dist'));
for (const name of ['index.html', 'styles.css', 'src', 'assets', 'examples', '_headers']) await cp(resolve(root, name), resolve(root, 'dist', name), { recursive: true });
console.log('Static site built in dist/.');

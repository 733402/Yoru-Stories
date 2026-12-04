// Downloads the scripts the app needs to draw Live2D models into content/runtime/.
// The app then downloads them from your server like any other asset, and keeps them offline.
//
//   pixi.min.js         PixiJS 6 (MIT)
//   cubism4.min.js      pixi-live2d-display 0.4 (MIT)
//   live2dcubismcore.min.js   Live2D Cubism Core — NOT open source. It is covered by the
//                       Live2D Proprietary Software License. Read it before you distribute an app:
//                       https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html
import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '..', process.env.CONTENT_DIR ?? '../content', 'runtime');
const files = {
  'pixi.min.js': 'https://cdn.jsdelivr.net/npm/pixi.js@6.5.10/dist/browser/pixi.min.js',
  'cubism4.min.js': 'https://cdn.jsdelivr.net/npm/pixi-live2d-display@0.4.0/dist/cubism4.min.js',
  'live2dcubismcore.min.js': 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js',
};

await mkdir(out, { recursive: true });
for (const [name, url] of Object.entries(files)) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(resolve(out, name), buf);
  console.log(`${name}  ${(buf.length / 1024).toFixed(0)} KB`);
}
console.log(`\nSaved to ${out}`);
console.log('Live2D Cubism Core is licensed by Live2D Inc. — check their license terms for your use.');

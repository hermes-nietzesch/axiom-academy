import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const sourceDir = path.join(rootDir, 'node_modules', 'pyodide');
const targetDir = path.join(rootDir, 'public', 'pyodide', 'v0.29.5');

const PYODIDE_ASSETS = [
  'pyodide.mjs',
  'pyodide.asm.js',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
];

if (!fs.existsSync(sourceDir)) {
  console.error(`[copy-pyodide] Missing ${sourceDir}. Run npm install first.`);
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });

let copiedCount = 0;
for (const filename of PYODIDE_ASSETS) {
  const srcPath = path.join(sourceDir, filename);
  const dstPath = path.join(targetDir, filename);

  if (!fs.existsSync(srcPath)) {
    console.error(`[copy-pyodide] Missing required Pyodide asset: ${srcPath}`);
    process.exit(1);
  }

  const srcStat = fs.statSync(srcPath);
  const dstExists = fs.existsSync(dstPath);
  const dstStat = dstExists ? fs.statSync(dstPath) : null;

  if (!dstStat || dstStat.size !== srcStat.size || dstStat.mtimeMs < srcStat.mtimeMs) {
    fs.copyFileSync(srcPath, dstPath);
    copiedCount += 1;
  }
}

console.log(
  `[copy-pyodide] Verified ${PYODIDE_ASSETS.length} Pyodide v0.29.5 assets in public/pyodide/v0.29.5 (${copiedCount} copied).`,
);

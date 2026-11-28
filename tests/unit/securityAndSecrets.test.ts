import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|mjs|json|html|toml|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Security and secret hygiene checks', () => {
  it('contains zero API keys, VITE_ secret variables, or paid API calls in Sprint 0 source', () => {
    const root = process.cwd();
    const files = [
      ...walkFiles(path.join(root, 'src')),
      ...walkFiles(path.join(root, 'curriculum')),
      path.join(root, 'index.html'),
      path.join(root, 'netlify.toml'),
    ];

    const forbiddenPatterns = [
      /sk-[A-Za-z0-9]{16,}/,
      /OPENAI_API_KEY/,
      /VITE_[A-Z0-9_]*(KEY|SECRET|TOKEN)/,
      /api\.openai\.com\/v1/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `Forbidden pattern ${pattern} found in ${file}`).not.toMatch(pattern);
      }
    }
  });
});

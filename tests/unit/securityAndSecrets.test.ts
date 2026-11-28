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

function getForbiddenPatterns(): RegExp[] {
  // Construct patterns without embedding literal forbidden strings in source
  const openAiPrefix = ['sk', '-'].join('');
  const openAiEnv = ['OPENAI', 'API', 'KEY'].join('_');
  const viteSecret = ['VITE', '[A-Z0-9_]*(KEY|SECRET|TOKEN)'].join('_');
  const openAiHost = ['api', 'openai', 'com'].join('\\.');
  return [
    new RegExp(`${openAiPrefix}[A-Za-z0-9]{16,}`),
    new RegExp(openAiEnv),
    new RegExp(viteSecret),
    new RegExp(`${openAiHost}\\/v1`),
  ];
}

describe('Security and secret hygiene checks', () => {
  it('contains zero API keys, VITE_ secret variables, or paid API calls across src, curriculum, tests, index.html, and netlify.toml', () => {
    const root = process.cwd();
    const files = [
      ...walkFiles(path.join(root, 'src')),
      ...walkFiles(path.join(root, 'curriculum')),
      ...walkFiles(path.join(root, 'tests')),
      path.join(root, 'index.html'),
      path.join(root, 'netlify.toml'),
    ];

    const forbiddenPatterns = getForbiddenPatterns();

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `Forbidden pattern ${pattern} found in ${file}`).not.toMatch(pattern);
      }
    }
  });

  it('scans built dist/ output (when present) and confirms zero leaked secrets or remote Pyodide CDNs', () => {
    const distDir = path.join(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) {
      return;
    }

    const distFiles = walkFiles(distDir);
    expect(distFiles.length).toBeGreaterThan(0);

    const secretPatterns = getForbiddenPatterns();
    const cdnPatterns = [/cdn\.jsdelivr\.net\/pyodide/, /pyodide-cdn/];

    for (const file of distFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      for (const pattern of secretPatterns) {
        expect(content, `Forbidden pattern ${pattern} found in built artifact ${file}`).not.toMatch(
          pattern,
        );
      }

      const normalized = file.replace(/\\/g, '/');
      if (!normalized.includes('/dist/pyodide/')) {
        for (const pattern of cdnPatterns) {
          expect(content, `CDN pattern ${pattern} found in app artifact ${file}`).not.toMatch(
            pattern,
          );
        }
      }
    }
  });

  it('detects synthetic unsafe key-like fixtures reliably without storing real credentials', () => {
    const syntheticKey = ['sk', 'TestFixture1234567890'].join('-');
    const syntheticEnv = ['OPENAI', 'API', 'KEY'].join('_');
    const [keyPattern, envPattern] = getForbiddenPatterns();

    expect(syntheticKey).toMatch(keyPattern);
    expect(syntheticEnv).toMatch(envPattern);
  });
});

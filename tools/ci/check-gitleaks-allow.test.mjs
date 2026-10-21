// Tests for the inline gitleaks allow-marker reason check (D-167).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { findUnjustifiedAllows } from './check-gitleaks-allow.mjs';

const MARK = 'gitleaks' + ':allow'; // split so this test file doesn't contain the marker itself
const src = (file, text) => ({ file, text });

describe('findUnjustifiedAllows', () => {
  it('accepts a reason on the line above', () => {
    const text = `// Fake value used only to prove it never appears in output.\nconst s = 'x'; // ${MARK}\n`;
    assert.deepEqual(findUnjustifiedAllows([src('a.ts', text)]), []);
  });

  it('accepts a reason on the same line after the marker', () => {
    const text = `const s = 'x'; // ${MARK} — fake fixture value for the redaction test\n`;
    assert.deepEqual(findUnjustifiedAllows([src('a.ts', text)]), []);
  });

  it('accepts a # comment above (YAML, shell)', () => {
    const text = `# Placeholder token for docs examples, not real\ntoken: x # ${MARK}\n`;
    assert.deepEqual(findUnjustifiedAllows([src('a.yml', text)]), []);
  });

  it('flags a marker with no reason, with file and line', () => {
    const text = `const a = 1;\nconst s = 'x'; // ${MARK}\n`;
    assert.deepEqual(findUnjustifiedAllows([src('b.ts', text)]), [{ file: 'b.ts', line: 2 }]);
  });

  it('does not count a too-short comment as a reason', () => {
    const text = `// ok\nconst s = 'x'; // ${MARK} ok\n`;
    assert.deepEqual(findUnjustifiedAllows([src('c.ts', text)]), [{ file: 'c.ts', line: 2 }]);
  });

  it('does not count code on the line above as a reason', () => {
    const text = `const previous = 'not a comment at all here';\nconst s = 'x'; // ${MARK}\n`;
    assert.equal(findUnjustifiedAllows([src('d.ts', text)]).length, 1);
  });
});

describe('check-gitleaks-allow CLI', () => {
  const repo = (files) => {
    const root = mkdtempSync(join(tmpdir(), 'gl-allow-'));
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(join(root, rel, '..'), { recursive: true });
      writeFileSync(join(root, rel), text);
    }
    return root;
  };
  const run = (root) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'check-gitleaks-allow.mjs'), root], {
      encoding: 'utf8',
    });

  it('passes when every marker has a reason; ignores docs, Markdown and node_modules', () => {
    const res = run(
      repo({
        'src/a.ts': `// Fake value used only in this test fixture.\nconst s = 'x'; // ${MARK}\n`,
        'docs/notes.md': `mentions ${MARK} without a reason\n`,
        'README.md': `${MARK}\n`,
        'node_modules/pkg/x.js': `y; // ${MARK}\n`,
      }),
    );
    assert.equal(res.status, 0, res.stderr);
  });

  it('fails and names file:line for a marker without a reason', () => {
    const res = run(repo({ 'apps/api/src/b.ts': `const s = 'x'; // ${MARK}\n` }));
    assert.equal(res.status, 1);
    assert.match(res.stderr.replaceAll('\\', '/'), /apps\/api\/src\/b\.ts:1/);
  });
});

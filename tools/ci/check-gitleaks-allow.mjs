// D-167: every inline gitleaks allow marker needs a reason next to it — after the marker on the
// same line, or in a comment on the line directly above — and must be listed in the PM0.1-S06
// notes. Usage: node tools/ci/check-gitleaks-allow.mjs [root]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = 'gitleaks' + ':allow'; // split so this file doesn't contain the marker itself
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', 'docs']);
const COMMENT = /^\s*(?:\/\/|#|\/\*|\*)\s*(.*)$/;
const words = (text) => (text.match(/[A-Za-z]{2,}/g) ?? []).length;

/** @param {{ file: string, text: string }[]} sources */
export function findUnjustifiedAllows(sources) {
  const problems = [];
  for (const { file, text } of sources) {
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      const at = line.indexOf(MARK);
      if (at === -1) return;
      const after = line.slice(at + MARK.length);
      const above = COMMENT.exec(lines[i - 1] ?? '');
      if (words(after) >= 3 || (above && words(above[1]) >= 3)) return;
      problems.push({ file, line: i + 1 });
    });
  }
  return problems;
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(path);
    } else if (!entry.name.endsWith('.md')) {
      yield path;
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? '.';
  if (!existsSync(root)) {
    console.error(`check-gitleaks-allow: root '${root}' does not exist.`);
    process.exit(2);
  }
  const sources = [...walk(root)].map((p) => ({
    file: relative(root, p).replaceAll('\\', '/'),
    text: readFileSync(p, 'utf8'),
  }));
  const problems = findUnjustifiedAllows(sources);
  if (problems.length > 0) {
    console.error(
      `check-gitleaks-allow: ${problems.length} ${MARK} marker(s) without a reason. Add a comment ` +
        'explaining why the value is not a secret (on the same line after the marker or on the ' +
        'line above), and list it in the PM0.1-S06 notes (D-167).\n' +
        problems.map((p) => `${p.file}:${p.line}`).join('\n'),
    );
    process.exit(1);
  }
  console.log(`check-gitleaks-allow: every ${MARK} marker has a reason.`);
}

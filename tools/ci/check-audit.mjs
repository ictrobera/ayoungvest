// Weekly audit gate (PM0.1-S06, SEC-07, D-154): fails on any high or critical advisory unless a
// valid exception exists. Exceptions (.github/audit-exceptions.json) are allowed only for high
// advisories in dev-only dependencies with no fix yet, with a reason and a review date at most
// 30 days ahead. Usage:
//   node tools/ci/check-audit.mjs <audit.json> <audit-prod.json> <exceptions.json> <summary.md>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const GATED = new Set(['high', 'critical']);
const MAX_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const advisoryId = (via) => via.url?.split('/').pop() ?? String(via.source);

/** Advisories reported directly on each package (string `via` entries are transitive). */
function gatedAdvisories(audit) {
  const out = [];
  for (const vuln of Object.values(audit?.vulnerabilities ?? {})) {
    for (const via of vuln.via ?? []) {
      if (typeof via === 'object' && GATED.has(via.severity)) {
        out.push({
          package: vuln.name,
          id: advisoryId(via),
          severity: via.severity,
          title: via.title,
          url: via.url,
          fixAvailable: Boolean(vuln.fixAvailable),
        });
      }
    }
  }
  return out;
}

function exceptionProblem(exception, item, isProd, today) {
  if (!exception.reason?.trim()) return 'the exception has no reason';
  if (item.severity === 'critical') return 'critical advisories cannot be excepted';
  if (isProd) return 'it is a production dependency (only dev-only dependencies can be excepted)';
  if (item.fixAvailable) return 'a fix is available (update the dependency instead)';
  const days = (Date.parse(exception.reviewBy) - Date.parse(today)) / DAY_MS;
  if (Number.isNaN(days)) return 'the review date is not a valid YYYY-MM-DD date';
  if (days < 0) return `the exception expired on ${exception.reviewBy}`;
  if (days > MAX_DAYS) return `the review date is more than ${MAX_DAYS} days ahead`;
  return null;
}

export function evaluateAudit(auditAll, auditProd, exceptions, today) {
  const prodPackages = new Set(Object.keys(auditProd?.vulnerabilities ?? {}));
  const failures = [];
  const accepted = [];
  const used = new Set();

  for (const item of gatedAdvisories(auditAll)) {
    const label =
      `\`${item.package}\` — ${item.id} (${item.severity}): ${item.title ?? ''} ${item.url ?? ''}`.trim();
    const idx = exceptions.findIndex((e) => e.package === item.package && e.advisory === item.id);
    if (idx === -1) {
      failures.push(`${label} — no exception.`);
      continue;
    }
    used.add(idx);
    const problem = exceptionProblem(exceptions[idx], item, prodPackages.has(item.package), today);
    if (problem) failures.push(`${label} — exception rejected: ${problem}.`);
    else
      accepted.push(
        `${label} — reason: ${exceptions[idx].reason}; review by ${exceptions[idx].reviewBy}.`,
      );
  }
  const stale = exceptions
    .filter((_, i) => !used.has(i))
    .map((e) => `\`${e.package}\` — ${e.advisory}: no longer needed, remove it.`);

  const section = (title, items) =>
    items.length ? `### ${title}\n\n- ${items.join('\n- ')}\n` : '';
  const summary = [
    `## Weekly dependency audit (${today})`,
    failures.length
      ? `**Failed:** ${failures.length} high/critical advisory problem(s).`
      : '**Passed:** no unexcepted high or critical advisories.',
    section('Problems', failures),
    section('Accepted exceptions (reviewed weekly)', accepted),
    section('Unused exceptions', stale),
  ]
    .filter(Boolean)
    .join('\n\n');
  return { failed: failures.length > 0, summary };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [allPath, prodPath, exceptionsPath, summaryPath] = process.argv.slice(2);
  const read = (p, fallback) =>
    p && existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback;
  const today = new Date().toISOString().slice(0, 10);
  const result = evaluateAudit(
    read(allPath, {}),
    read(prodPath, {}),
    read(exceptionsPath, []),
    today,
  );
  if (summaryPath) writeFileSync(summaryPath, `${result.summary}\n`);
  console.log(result.summary);
  process.exit(result.failed ? 1 : 0);
}

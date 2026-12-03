// The weekly ZAP baseline's gate (PP1.14-S03, SEC-04, D-596 Q-6): fails on any medium or high
// alert that `.zap/rules.tsv` doesn't accept (IGNORE with a reason), and writes a Markdown summary
// for the job page and the `security` issue. Low and informational alerts are listed, never fail.
// Usage: node tools/ci/zap-gate.mjs <zap-report.json> <rules.tsv> <summary.md>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RISK = ['Informational', 'Low', 'Medium', 'High'];

/** Accepted alerts from rules.tsv: `<plugin id>\tIGNORE\t<reason>`; `#` lines are comments. */
export function acceptedRules(tsv) {
  const accepted = new Map();
  const problems = [];
  tsv.split(/\r?\n/).forEach((line, i) => {
    if (line.trim() === '' || line.startsWith('#')) return;
    const [id, action, reason = ''] = line.split('\t');
    if (!/^\d+$/.test(id ?? '') || !['IGNORE', 'WARN', 'FAIL'].includes(action ?? '')) {
      problems.push(`line ${i + 1}: expected "<plugin id><TAB>IGNORE|WARN|FAIL<TAB>(reason)"`);
      return;
    }
    if (action !== 'IGNORE') return;
    if (reason.replace(/[()]/g, '').trim().split(/\s+/).length < 3) {
      problems.push(`line ${i + 1}: plugin ${id} is ignored without a reason of 3+ words`);
      return;
    }
    accepted.set(id, reason.trim());
  });
  return { accepted, problems };
}

/** Every alert in a ZAP JSON report, one per plugin id and site. */
export function alertsOf(report) {
  return (report.site ?? []).flatMap((site) =>
    (site.alerts ?? []).map((alert) => ({
      site: site['@name'] ?? '',
      id: String(alert.pluginid),
      name: alert.name ?? alert.alert ?? '',
      risk: Number(alert.riskcode),
      count: Number(alert.count ?? alert.instances?.length ?? 0),
    })),
  );
}

/** The gate: `failing` are medium/high alerts not accepted. */
export function gate(alerts, accepted) {
  const failing = alerts.filter((a) => a.risk >= 2 && !accepted.has(a.id));
  return { failing, ok: failing.length === 0 };
}

export function summary(alerts, accepted, failing) {
  const row = (a) =>
    `| ${RISK[a.risk] ?? a.risk} | ${a.id} | ${a.name} | ${a.count} | ${
      accepted.has(a.id) ? `accepted: ${accepted.get(a.id)}` : a.risk >= 2 ? '**fails**' : ''
    } |`;
  const sorted = [...alerts].sort((a, b) => b.risk - a.risk || a.id.localeCompare(b.id));
  return [
    `## ZAP baseline: ${failing.length === 0 ? 'passed' : `${failing.length} medium or high alert(s) to fix or accept`}`,
    '',
    sorted.length === 0 ? 'No alerts.' : '| Risk | Plugin | Alert | URLs | Note |',
    ...(sorted.length === 0 ? [] : ['|---|---|---|---|---|', ...sorted.map(row)]),
    '',
    'Accept an alert only with a reason: a line in `.zap/rules.tsv` (docs/launch/security-automation.md).',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [reportPath, rulesPath, summaryPath] = process.argv.slice(2);
  if (!reportPath || !rulesPath || !summaryPath) {
    console.error('Usage: node tools/ci/zap-gate.mjs <zap-report.json> <rules.tsv> <summary.md>');
    process.exit(2);
  }
  const { accepted, problems } = acceptedRules(readFileSync(rulesPath, 'utf8'));
  if (problems.length > 0) {
    console.error(`zap-gate: ${rulesPath} has problems:\n${problems.join('\n')}`);
    process.exit(1);
  }
  const alerts = alertsOf(JSON.parse(readFileSync(reportPath, 'utf8')));
  const { failing, ok } = gate(alerts, accepted);
  const text = summary(alerts, accepted, failing);
  writeFileSync(summaryPath, text);
  console.log(text);
  process.exit(ok ? 0 : 1);
}

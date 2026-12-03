// Tests for the ZAP baseline gate (PP1.14-S03, D-596 Q-6).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { acceptedRules, alertsOf, gate } from './zap-gate.mjs';

const SCRIPT = join(import.meta.dirname, 'zap-gate.mjs');

const report = (...alerts) => ({
  site: [
    {
      '@name': 'http://localhost:4173',
      alerts: alerts.map(([pluginid, riskcode, name]) => ({
        pluginid: String(pluginid),
        riskcode: String(riskcode),
        name,
        count: '2',
      })),
    },
  ],
});

describe('acceptedRules', () => {
  it('reads IGNORE lines with reasons and skips comments', () => {
    const { accepted, problems } = acceptedRules(
      '# comment\n10055\tIGNORE\t(style-src needs unsafe-inline for toasts)\n10020\tWARN\t\n',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual([...accepted.keys()], ['10055']);
  });

  it('refuses an IGNORE without a real reason and malformed lines', () => {
    const { problems } = acceptedRules('10055\tIGNORE\t(ok)\nnot a rule\n');
    assert.equal(problems.length, 2);
    assert.match(problems[0], /without a reason/);
  });
});

describe('gate', () => {
  it('fails on medium and high alerts that are not accepted, never on low ones', () => {
    const alerts = alertsOf(
      report([10055, 2, 'CSP: style-src unsafe-inline'], [10038, 3, 'X'], [10035, 1, 'HSTS']),
    );
    const accepted = new Map([['10055', 'reason here please']]);
    const { failing, ok } = gate(alerts, accepted);
    assert.equal(ok, false);
    assert.deepEqual(
      failing.map((a) => a.id),
      ['10038'],
    );
    assert.equal(
      gate(
        alerts.filter((a) => a.id !== '10038'),
        accepted,
      ).ok,
      true,
    );
  });
});

describe('zap-gate CLI', () => {
  const run = (alerts, rules) => {
    const dir = mkdtempSync(join(tmpdir(), 'zap-'));
    writeFileSync(join(dir, 'report.json'), JSON.stringify(report(...alerts)));
    writeFileSync(join(dir, 'rules.tsv'), rules);
    const result = spawnSync(
      process.execPath,
      [SCRIPT, join(dir, 'report.json'), join(dir, 'rules.tsv'), join(dir, 'summary.md')],
      { encoding: 'utf8' },
    );
    return { ...result, summary: readFileSync(join(dir, 'summary.md'), 'utf8') };
  };

  it('passes when every medium alert is accepted, and lists them in the summary', () => {
    const result = run([[10055, 2, 'CSP']], '10055\tIGNORE\t(accepted for a stated reason)\n');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.summary, /passed/);
    assert.match(result.summary, /accepted: \(accepted for a stated reason\)/);
  });

  it('fails on a new medium alert and says which', () => {
    const result = run([[90022, 2, 'Application Error Disclosure']], '');
    assert.equal(result.status, 1);
    assert.match(result.summary, /1 medium or high alert/);
    assert.match(
      result.summary,
      /\| Medium \| 90022 \| Application Error Disclosure \| 2 \| \*\*fails\*\* \|/,
    );
  });
});

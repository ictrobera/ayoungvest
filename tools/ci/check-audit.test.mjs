// Unit tests for the weekly audit gate and its exception process (PM0.1-S06, D-154).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { evaluateAudit } from './check-audit.mjs';

const TODAY = '2026-10-20';
const advisory = (pkg, id, severity, title = 'issue') => ({
  name: pkg,
  severity,
  via: [{ source: 1, name: pkg, title, url: `https://github.com/advisories/${id}`, severity }],
  fixAvailable: false,
});
const audit = (...vulns) => ({
  vulnerabilities: Object.fromEntries(vulns.map((v) => [v.name, v])),
});
const NONE = audit();

describe('evaluateAudit', () => {
  it('passes with no advisories', () => {
    assert.equal(evaluateAudit(NONE, NONE, [], TODAY).failed, false);
  });

  it('ignores moderate and low advisories', () => {
    const all = audit(advisory('a', 'GHSA-aaaa', 'moderate'), advisory('b', 'GHSA-bbbb', 'low'));
    assert.equal(evaluateAudit(all, NONE, [], TODAY).failed, false);
  });

  it('fails on a high advisory', () => {
    const r = evaluateAudit(audit(advisory('lodash', 'GHSA-high', 'high')), NONE, [], TODAY);
    assert.equal(r.failed, true);
    assert.match(r.summary, /lodash.*GHSA-high.*high/);
  });

  it('fails on a critical advisory', () => {
    const r = evaluateAudit(audit(advisory('minimist', 'GHSA-crit', 'critical')), NONE, [], TODAY);
    assert.equal(r.failed, true);
  });

  it('ignores transitive "via" references (the advisory is counted on its own package)', () => {
    const parent = { name: 'parent', severity: 'high', via: ['lodash'], fixAvailable: false };
    const all = audit(parent, advisory('lodash', 'GHSA-high', 'high'));
    const r = evaluateAudit(
      all,
      NONE,
      [
        {
          package: 'lodash',
          advisory: 'GHSA-high',
          reason: 'dev only, no fix',
          reviewBy: '2026-11-01',
        },
      ],
      TODAY,
    );
    assert.equal(r.failed, false);
  });

  const exception = {
    package: 'devtool',
    advisory: 'GHSA-dev',
    reason: 'dev-only, no fix yet',
    reviewBy: '2026-11-10',
  };

  it('accepts a valid exception: high, dev-only, no fix, review date within 30 days', () => {
    const r = evaluateAudit(
      audit(advisory('devtool', 'GHSA-dev', 'high')),
      NONE,
      [exception],
      TODAY,
    );
    assert.equal(r.failed, false);
    assert.match(r.summary, /Accepted exceptions.*devtool.*GHSA-dev.*2026-11-10/s);
  });

  it('rejects an exception for a production dependency', () => {
    const all = audit(advisory('devtool', 'GHSA-dev', 'high'));
    const r = evaluateAudit(all, all, [exception], TODAY);
    assert.equal(r.failed, true);
    assert.match(r.summary, /production dependency/);
  });

  it('rejects an exception for a critical advisory', () => {
    const r = evaluateAudit(
      audit(advisory('devtool', 'GHSA-dev', 'critical')),
      NONE,
      [exception],
      TODAY,
    );
    assert.equal(r.failed, true);
    assert.match(r.summary, /critical/);
  });

  it('rejects an exception when a fix is available', () => {
    const v = { ...advisory('devtool', 'GHSA-dev', 'high'), fixAvailable: true };
    const r = evaluateAudit(audit(v), NONE, [exception], TODAY);
    assert.equal(r.failed, true);
    assert.match(r.summary, /fix is available/);
  });

  it('fails on an expired exception', () => {
    const r = evaluateAudit(
      audit(advisory('devtool', 'GHSA-dev', 'high')),
      NONE,
      [{ ...exception, reviewBy: '2026-10-19' }],
      TODAY,
    );
    assert.equal(r.failed, true);
    assert.match(r.summary, /expired/);
  });

  it('rejects a review date more than 30 days ahead', () => {
    const r = evaluateAudit(
      audit(advisory('devtool', 'GHSA-dev', 'high')),
      NONE,
      [{ ...exception, reviewBy: '2026-12-01' }],
      TODAY,
    );
    assert.equal(r.failed, true);
    assert.match(r.summary, /30 days/);
  });

  it('rejects an exception without a reason', () => {
    const r = evaluateAudit(
      audit(advisory('devtool', 'GHSA-dev', 'high')),
      NONE,
      [{ ...exception, reason: '' }],
      TODAY,
    );
    assert.equal(r.failed, true);
  });

  it('reports exceptions that no longer match anything (remove them)', () => {
    const r = evaluateAudit(NONE, NONE, [exception], TODAY);
    assert.equal(r.failed, false);
    assert.match(r.summary, /no longer needed/);
  });
});

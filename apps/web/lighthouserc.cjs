// Lighthouse CI (PP1.14-S05a, PERF-01, D-598): the weekly run's settings and thresholds. The pages
// are given on the command line (.github/workflows/lighthouse.yml): `/` as a visitor, `/home` and
// `/opportunities` with a member's session cookie. Lighthouse's default mobile profile (150 ms,
// 1.6 Mbps, 4x CPU; formerly called "slow 3G") is PERF-01's "slow 3G" (D-598 Q-1). Three runs per
// page; the thresholds apply to the median.
module.exports = {
  ci: {
    collect: {
      numberOfRuns: 3,
      settings: {
        onlyCategories: ['performance'],
        chromeFlags: '--headless=new --no-sandbox',
      },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': [
          'error',
          { maxNumericValue: 3000, aggregationMethod: 'median' },
        ],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median' }],
      },
    },
    upload: { target: 'filesystem', outputDir: 'lighthouse-report' },
  },
};

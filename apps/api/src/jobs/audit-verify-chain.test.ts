import { describe, expect, it, vi } from 'vitest';

import { AuditChainBrokenError, auditVerifyChainProcessor } from './audit-verify-chain.js';

// PP1.2-S01: the nightly check reports a broken chain once per run and succeeds either way.
function setup(result: { valid: boolean; firstBrokenSeq?: string; checkedCount: number }) {
  const logger = { info: vi.fn(), error: vi.fn() };
  const errorReporter = { captureException: vi.fn(), flush: vi.fn() };
  const run = auditVerifyChainProcessor({
    audit: { verifyChain: vi.fn().mockResolvedValue(result) },
    logger: logger as never,
    errorReporter,
    clock: { now: () => new Date('2026-11-05T02:00:00.000Z') },
  });
  return { run: () => run({}, {} as never), logger, errorReporter };
}

describe('audit.verify-chain job', () => {
  it('logs a valid chain and reports nothing', async () => {
    const { run, logger, errorReporter } = setup({ valid: true, checkedCount: 12 });
    await run();
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ checkedCount: 12 }),
      'audit chain verified',
    );
    expect(errorReporter.captureException).not.toHaveBeenCalled();
  });

  it('reports a broken chain once, with the first broken seq', async () => {
    const { run, logger, errorReporter } = setup({
      valid: false,
      firstBrokenSeq: '5',
      checkedCount: 4,
    });
    await expect(run()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ firstBrokenSeq: '5' }),
      'audit chain broken',
    );
    expect(errorReporter.captureException).toHaveBeenCalledTimes(1);
    expect(errorReporter.captureException).toHaveBeenCalledWith(expect.any(AuditChainBrokenError), {
      firstBrokenSeq: '5',
      checkedCount: 4,
    });
  });
});

import { loadConfig } from '../../src/config/env.js';
import { createLogger, type Logger } from '../../src/shared/infrastructure/logger.js';

// Log capture (PP1.1-S03, DoD "no password, token or cookie appears in the logs"): a real logger,
// with the production redaction, that writes every line to memory at debug level.
export function captureLogs(): { logger: Logger; lines: string[]; text: () => string } {
  const lines: string[] = [];
  const config = { ...loadConfig(), LOG_LEVEL: 'debug' as const };
  const logger = createLogger(config, {
    service: 'api',
    destination: { write: (line: string) => void lines.push(line) },
  });
  return { logger, lines, text: () => lines.join('') };
}

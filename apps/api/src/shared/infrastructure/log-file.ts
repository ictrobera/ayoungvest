import {
  closeSync,
  fstatSync,
  mkdirSync,
  openSync,
  renameSync,
  statSync,
  writeSync,
} from 'node:fs';
import { dirname } from 'node:path';

// The API's log as a file (PP1.14-Y10, D-683). On Yegara, LiteSpeed's Node runner keeps only
// stderr, so the JSON lines would be lost on stdout. Several API processes can write the same
// file: each line is one append (O_APPEND), and a process that finds the file moved aside or
// gone opens the new one. At `maxBytes` the file becomes `<file>.1` (the older one replaced), as
// the tick's log does (cron-tick.sh). Owner-only (600): the lines hold account IDs and shortened IPs.

const CHECK_EVERY_MS = 10_000;

export class LogFile {
  private fd: number;
  private checkedAt = 0;

  constructor(
    private readonly path: string,
    private readonly maxBytes: number,
    private readonly now: () => number = Date.now,
  ) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.fd = this.open();
  }

  /** pino's destination: one complete JSON line per call. */
  write(line: string): void {
    if (this.now() - this.checkedAt >= CHECK_EVERY_MS) this.check();
    writeSync(this.fd, line);
  }

  private open(): number {
    return openSync(this.path, 'a', 0o600);
  }

  private reopen(): void {
    closeSync(this.fd);
    this.fd = this.open();
  }

  /** Moves the file aside when it is full, and follows another process's move. */
  private check(): void {
    this.checkedAt = this.now();
    let onDisk: ReturnType<typeof statSync> | undefined;
    try {
      onDisk = statSync(this.path);
    } catch {
      onDisk = undefined; // moved aside, or removed: open a new one
    }
    if (!onDisk || onDisk.ino !== fstatSync(this.fd).ino) return this.reopen();
    if (onDisk.size >= this.maxBytes) {
      try {
        renameSync(this.path, `${this.path}.1`);
      } catch {
        // another process moved it first
      }
      this.reopen();
    }
  }
}

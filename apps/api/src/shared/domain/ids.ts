import { randomBytes } from 'node:crypto';

// UUIDv7 IDs (RFC 9562) generated in the application (plan §2.2, D-175): 48-bit Unix milliseconds,
// version 7, a 12-bit counter in rand_a, the RFC variant and 62 random bits.
// Ordering is guaranteed within one process only (same-millisecond counter; counter overflow rolls
// into the next millisecond; a clock going backwards keeps the last timestamp). Across instances,
// IDs sort roughly by creation time.
const MAX_COUNTER = 0xfff;

export function createIdGenerator(nowMs: () => number = Date.now): () => string {
  let lastMs = -1;
  let counter = 0;

  return function nextId(): string {
    let ms = nowMs();
    if (ms > lastMs) {
      counter = randomBytes(2).readUInt16BE() & 0x7ff; // random start, leaves room to count up
    } else {
      ms = lastMs; // same millisecond, or the clock went backwards
      counter += 1;
      if (counter > MAX_COUNTER) {
        ms = lastMs + 1;
        counter = 0;
      }
    }
    lastMs = ms;

    const bytes = randomBytes(16);
    bytes.writeUIntBE(ms, 0, 6);
    bytes[6] = 0x70 | (counter >> 8);
    bytes[7] = counter & 0xff;
    bytes[8] = 0x80 | (bytes[8]! & 0x3f);
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}

/** Process-wide UUIDv7 generator. */
export const newId: () => string = createIdGenerator();

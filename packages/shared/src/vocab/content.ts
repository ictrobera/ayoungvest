// Post categories (PP1.8-S01, NET-14), approved in D-340 (the open M0.4-S12 item). Codes are stored
// in the database and append-only; English labels live in locales/en/vocab.json.

export const POST_CATEGORIES = [
  'progress',
  'question',
  'insight',
  'event',
  'resource',
  'opportunity_tip',
  'milestone',
  'call_for_collaboration',
] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];

import { config } from 'zod';

// Zod 4 probes once for `new Function` to speed up object parsing. Under the web's CSP
// (PP1.14-S02, D-595) the probe is blocked and caught, but every page that parses data would report
// a violation, so the web uses Zod without it. Imported first in main.tsx, before any parsing.
config({ jitless: true });

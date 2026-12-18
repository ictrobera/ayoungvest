import { seed } from '../../src/scripts/db-seed.js';

// `npm run db:seed -w @ayoungvest/api` (PP1.1-S01): reference data every environment needs.
// The seed itself is src/scripts/db-seed.ts, so a release can run it compiled (PP1.14-Y6).
await seed();

// Passenger's startup file on Yegara (PP1.14-Y6, D-670): cPanel → Setup Node.js App →
// "Application startup file" = app.cjs. CommonJS, so it loads however LiteSpeed's Node runner
// requires it; the API itself is ESM and imported from here. Settings come from .env in this
// folder (the cron tick and the release read the same file); the release's commit is the
// version /api/v1/health reports.
'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');

process.chdir(__dirname);
try {
  process.loadEnvFile(join(__dirname, '.env'));
} catch {
  // Without .env the config check names every missing setting at start.
}
// Passenger gives the server its own socket whatever port the app asks for.
process.env.PORT ??= '3000';
try {
  const commit = /^commit=(\w+)$/m.exec(readFileSync(join(__dirname, 'RELEASE'), 'utf8'));
  if (commit) process.env.APP_VERSION ||= commit[1];
} catch {
  // A folder without RELEASE reports version "dev" (an empty APP_VERSION in .env counts as unset).
}

import('./dist/main.js').catch((error) => {
  console.error(error);
  process.exit(1);
});

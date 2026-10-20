import { limits } from '@ayoungvest/shared';

import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);

createApp().listen(port, () => {
  // pino replaces console logging in M0.2. The limits count proves the shared import (M0.1 T3).
  console.info(
    `API listening on http://localhost:${port} (shared limits: ${Object.keys(limits).length})`,
  );
});

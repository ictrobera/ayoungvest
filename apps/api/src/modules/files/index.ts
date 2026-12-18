import type { Router } from 'express';

import type { Container } from '../../container.js';

import { filesRoutes } from './http/files.routes.js';

// Files on the server's disk (PP1.14-Y1, D-646): registered before identity, so serving a file
// never loads a session.
export function register(container: Container, router: Router): void {
  router.use(filesRoutes(container.localFiles));
}

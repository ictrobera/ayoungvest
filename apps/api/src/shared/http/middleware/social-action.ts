import { requireVerified } from './require-verified.js';

// The one rule for every social action (PP1.5-S01, ACC-03, your P1.5 decision): signed in with a
// confirmed email. Follow, connect, block now; post, comment, like, message, publish later. CSRF
// is checked globally on every write.
export const socialAction = requireVerified;

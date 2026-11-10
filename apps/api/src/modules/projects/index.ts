// Projects module (PP1.6): the model and rules (S02); the authoring API (S03), publishing and
// lifecycle (S04), media and previews (S05) follow. Other modules use only what is exported here.
export { can, view, visitorSees, type ProjectView } from './domain/project.policy.js';
export { forbiddenKeys } from './domain/dto-allow-list.js';

/** No routes yet (S03). */
export function register(): void {}

// Architecture rules for apps/api (plan §1.4, PM0.1-S04, D-153). Layers apply to both
// `modules/<m>/<layer>/` and the shared kernel `shared/<layer>/`. Raw SQL (§1.4 rule 4) is
// checked by tools/ci/check-raw-sql.mjs, because dependency-cruiser only sees imports.

/** Matches a layer folder inside a module or the shared kernel. */
const layer = (name) => `(?:^|/)(?:modules/[^/]+|shared)/${name}/`;

// domain/ and application/ may import only these (D-153). Any addition needs a reason in the
// PM0.1-S04 notes and the decision log.
const ALLOWED_PACKAGES = [
  '^packages/shared/', // @ayoungvest/shared (workspace)
  '(?:^|/)node_modules/zod/',
  '^(?:node:)?crypto$', // node:crypto only (dependency-cruiser reports core modules without node:)
  '^\\.{1,2}/', // unresolved relative imports are reported by not-to-unresolvable instead
];
const INTERNAL = '^(?:apps|tools)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-prisma-outside-infrastructure',
      comment:
        'R1: @prisma/client may only be imported from infrastructure/ (incl. shared/infrastructure/).',
      severity: 'error',
      from: { pathNot: '(?:^|/)infrastructure/' },
      to: { path: '(?:^|/)@prisma/client(?:/|$)' },
    },
    {
      name: 'domain-imports-only-domain',
      comment:
        "R2: a module's domain/ may import only its own domain/ and shared/domain/ (no application, infrastructure, http or other modules, not even index.ts).",
      severity: 'error',
      from: { path: '(?:^|/)modules/([^/]+)/domain/' },
      to: { path: INTERNAL, pathNot: '(?:^|/)modules/$1/domain/|(?:^|/)shared/domain/' },
    },
    {
      name: 'domain-imports-only-domain',
      comment: 'R2: shared/domain/ may import only shared/domain/.',
      severity: 'error',
      from: { path: '(?:^|/)shared/domain/' },
      to: { path: INTERNAL, pathNot: '(?:^|/)shared/domain/' },
    },
    {
      name: 'domain-application-allowed-imports',
      comment:
        'D-153: domain/ and application/ may import only @ayoungvest/shared, zod, node:crypto and internal paths. Add a package only with a reason in the slice notes and decision log.',
      severity: 'error',
      from: { path: [layer('domain'), layer('application')] },
      to: { pathNot: [INTERNAL, ...ALLOWED_PACKAGES] },
    },
    {
      name: 'application-no-infrastructure',
      comment: 'Layer table: application/ must not import any infrastructure/.',
      severity: 'error',
      from: { path: layer('application') },
      to: { path: layer('infrastructure') },
    },
    {
      name: 'application-no-http',
      comment: 'Layer table (D-153): application/ must not import any http/.',
      severity: 'error',
      from: { path: layer('application') },
      to: { path: layer('http') },
    },
    {
      name: 'infrastructure-no-http',
      comment: 'Layer table: infrastructure/ must not import any http/.',
      severity: 'error',
      from: { path: layer('infrastructure') },
      to: { path: layer('http') },
    },
    {
      name: 'http-no-infrastructure',
      comment: 'Layer table: http/ must not import any infrastructure/.',
      severity: 'error',
      from: { path: layer('http') },
      to: { path: layer('infrastructure') },
    },
    {
      name: 'http-no-domain',
      comment:
        'Layer table (D-153): http/ imports domain types and errors through its application layer (which re-exports them), never domain/ directly.',
      severity: 'error',
      from: { path: layer('http') },
      to: { path: layer('domain') },
    },
    {
      name: 'module-public-api-only',
      comment: "R3: a module may import another module only through that module's index.ts.",
      severity: 'error',
      from: { path: '(?:^|/)modules/([^/]+)/' },
      to: {
        path: '(?:^|/)modules/[^/]+/',
        pathNot: '(?:^|/)modules/$1/|(?:^|/)modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'no-circular',
      comment: 'Circular dependencies are not allowed.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      comment: 'Every import must resolve.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Layer rules apply to production code; tests may import test tools and other layers (PM0.2-S03).
    exclude: { path: '\\.test\\.ts$' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['development', 'import', 'types', 'default'],
    },
  },
};

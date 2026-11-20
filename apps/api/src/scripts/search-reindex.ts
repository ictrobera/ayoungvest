import { searchIndexer, type EntityType } from '../modules/search/index.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// `npm run search:reindex -w @ayoungvest/api -- [--entity profile|project] [--after <id>]`
// (PP1.9-S01, R-3): rebuilds the search documents of every profile and/or project, 200 at a time,
// in id order. Repeating it is harmless (each entity is written or deleted from its current
// state), so it repairs any drift. If a run stops, `--after` continues from the last id printed.
const USAGE = 'usage: npm run search:reindex -- [--entity profile|project] [--after <id>]';
const ENTITIES: readonly EntityType[] = ['profile', 'project'];

export async function reindexSearch(
  deps: CliDeps,
  args: readonly string[],
  log: (line: string) => void = () => {},
): Promise<string> {
  const entity = argValue(args, 'entity');
  if (entity !== undefined && !ENTITIES.includes(entity as EntityType)) {
    throw new UsageError(USAGE);
  }
  const after = argValue(args, 'after') ?? null;
  if (after !== null && entity === undefined) {
    throw new UsageError(`--after needs --entity. ${USAGE}`);
  }
  const indexer = searchIndexer(deps);
  const done: string[] = [];
  for (const type of entity ? [entity as EntityType] : ENTITIES) {
    const count = await indexer.reindex(type, {
      after,
      onBatch: (lastId, total) => log(`${type}: ${total} done, last id ${lastId}`),
    });
    done.push(`${count} ${type}(s)`);
  }
  return `Reindexed ${done.join(' and ')}.`;
}

if (isMain(import.meta.url)) {
  await runCli('search:reindex', (deps) =>
    reindexSearch(deps, process.argv.slice(2), (line) => console.log(line)),
  );
}

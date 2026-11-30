import type { PersonalDataEraser, PersonalDataExporter } from './ports.js';

// The erasers and exporters, registered by their modules at start (PP1.12-S01; adapters in S02).
// Registering a name again replaces it (the API and the worker both register).

const erasers = new Map<string, PersonalDataEraser>();
const exporters = new Map<string, PersonalDataExporter>();

export function registerEraser(name: string, eraser: PersonalDataEraser): void {
  erasers.set(name, eraser);
}

export function registerExporter(exporter: PersonalDataExporter): void {
  exporters.set(exporter.module, exporter);
}

/** The erasers in the order the purge runs them. */
export const orderedErasers = (): PersonalDataEraser[] =>
  [...erasers.values()].sort((a, b) => a.order - b.order);

/** The same with their names, for a purge that records each finished module (S03c). */
export const orderedEraserEntries = (): [string, PersonalDataEraser][] =>
  [...erasers.entries()].sort(([, a], [, b]) => a.order - b.order);

export const allExporters = (): PersonalDataExporter[] => [...exporters.values()];

/** Every model some eraser claims (the coverage test). */
export const claimedModels = (): Set<string> =>
  new Set([...erasers.values()].flatMap((e) => e.models));

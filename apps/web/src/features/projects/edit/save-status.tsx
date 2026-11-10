import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { localCopy } from './local-copy';

import { useFormat } from '@/shared/lib/useFormat';

// The editor's one save status (PP1.6-S11, UI-05): each section reports its state, the page shows
// the most important one, read out politely by screen readers. Conflict and error come first, then
// offline, then saving; otherwise the time of the last save.

export type SectionState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: Date }
  | { kind: 'offline' }
  | { kind: 'error' }
  | { kind: 'conflict' };
const ORDER: SectionState['kind'][] = ['conflict', 'error', 'offline', 'saving', 'saved', 'idle'];

type Report = (section: string, state: SectionState) => void;
const ReportContext = createContext<Report>(() => {});
const StatesContext = createContext<Record<string, SectionState>>({});

export function SaveStatusProvider({ children }: { children: ReactNode }) {
  const [states, setStates] = useState<Record<string, SectionState>>({});
  const report = useCallback<Report>(
    (section, state) => setStates((all) => ({ ...all, [section]: state })),
    [],
  );
  return (
    <ReportContext value={report}>
      <StatesContext value={states}>{children}</StatesContext>
    </ReportContext>
  );
}

export const useReportStatus = () => use(ReportContext);

/** True while any section is saving: publishing waits for it (PP1.6-S13). */
export const useAnySaving = () =>
  Object.values(use(StatesContext)).some((state) => state.kind === 'saving');

export function SaveStatus() {
  const { t } = useTranslation(['projects']);
  const { formatTime } = useFormat();
  const states = Object.values(use(StatesContext));
  const shown = useMemo(() => {
    for (const kind of ORDER) {
      const found = states.filter((s) => s.kind === kind);
      if (found.length === 0) continue;
      if (kind !== 'saved') return found[0]!;
      // The most recent save.
      return found.reduce((a, b) => ((a as { at: Date }).at > (b as { at: Date }).at ? a : b));
    }
    return { kind: 'idle' } as SectionState;
  }, [states]);
  const text = (() => {
    switch (shown.kind) {
      case 'idle':
        return '';
      case 'saved':
        return t('projects:autosave.saved', { time: formatTime(shown.at) });
      case 'offline':
        return t(
          localCopy.available ? 'projects:autosave.offline' : 'projects:autosave.offlineNoCopy',
        );
      default:
        return t(`projects:autosave.${shown.kind}`);
    }
  })();
  return (
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {text}
    </p>
  );
}

import { REPORT_REASONS, publishedLegalDocuments, type SettingValues } from '@ayoungvest/shared';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useSaveSetting } from '../api';

import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// The simple settings (PP1.13-S05a; ADM-01; D-574, D-582): each in its own card with its own Save,
// which asks for the password when needed and says "Setting saved."; a rejected value shows what
// to fix next to the form. The legal versions are read-only and link to the documents.

const ALWAYS_URGENT = 'scam_fraud';
const KNOWN_PROBLEMS = new Set([
  'ENDS_BEFORE_START',
  'ENDS_IN_PAST',
  'HTTPS_REQUIRED',
  'INVALID_URL',
  'TOO_LONG',
  'REQUIRED',
  'PLAIN_TEXT_ONLY',
  'SCAM_FRAUD_REQUIRED',
]);

/** A problem code in words; codes without their own text (numbers out of range…) say what to do. */
export function useProblemText() {
  const { t } = useTranslation('admin');
  return (code: string) => t(`settings.errors.${KNOWN_PROBLEMS.has(code) ? code : 'other'}`);
}

export function SettingCard({
  title,
  hint,
  children,
  problems = [],
  failure = null,
  footer,
}: {
  title: string;
  hint?: string | undefined;
  children: ReactNode;
  problems?: readonly string[];
  failure?: string | null;
  footer?: ReactNode;
}) {
  const text = useProblemText();
  return (
    <section className="flex flex-col gap-3 rounded-md border p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {children}
      {(problems.length > 0 || failure) && (
        <div role="alert" className="text-sm text-destructive">
          {[...new Set(problems)].map((code) => (
            <p key={code}>{text(code)}</p>
          ))}
          {failure && <p>{failure}</p>}
        </div>
      )}
      {footer}
    </section>
  );
}

function SaveButton({
  busy,
  onClick,
  label,
}: {
  busy: boolean;
  onClick: () => void;
  label?: string;
}) {
  const { t } = useTranslation('admin');
  return (
    <Button className="self-start" disabled={busy} onClick={onClick}>
      {label ?? t('settings.save')}
    </Button>
  );
}

export function LegalVersionsCard({ versions }: { versions: Record<string, string> }) {
  const { t } = useTranslation(['admin', 'legal']);
  return (
    <SettingCard title={t('admin:settings.legal.title')} hint={t('admin:settings.legal.hint')}>
      <ul className="flex flex-col gap-1">
        {Object.entries(versions).map(([type, version]) => {
          // Stored types (`code_of_conduct`) differ from the pages' slugs (`conduct`).
          const slug = publishedLegalDocuments.find((d) => d.type === type)?.slug ?? type;
          return (
            <li key={type}>
              <Link to={`/legal/${slug}/${version}`} className="underline underline-offset-4">
                {t(`legal:title.${slug}`)}
              </Link>
              {' — '}
              {t('admin:settings.legal.version', { version })}
            </li>
          );
        })}
      </ul>
    </SettingCard>
  );
}

export function RecheckDaysCard({ value }: { value: number }) {
  const { t } = useTranslation('admin');
  const id = useId();
  const [days, setDays] = useState(String(value));
  const { save, busy, problems, failure, dialog } = useSaveSetting('opportunities.recheckDays');
  return (
    <SettingCard
      title={t('settings.recheck.title')}
      problems={problems}
      failure={failure}
      footer={<SaveButton busy={busy} onClick={() => void save(Number(days))} />}
    >
      {dialog}
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{t('settings.recheck.label')}</Label>
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={7}
          max={180}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="w-32"
          aria-invalid={problems.length > 0}
        />
        <p className="text-sm text-muted-foreground">{t('settings.recheck.hint')}</p>
      </div>
    </SettingCard>
  );
}

export function UrgentReasonsCard({ value }: { value: SettingValues['moderation.urgentReasons'] }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(value));
  const { save, busy, problems, failure, dialog } = useSaveSetting('moderation.urgentReasons');
  const toggle = (reason: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(reason);
      else next.delete(reason);
      return next;
    });
  return (
    <SettingCard
      title={t('admin:settings.urgent.title')}
      hint={t('admin:settings.urgent.hint')}
      problems={problems}
      failure={failure}
      footer={
        <SaveButton
          busy={busy}
          onClick={() => void save(REPORT_REASONS.filter((r) => chosen.has(r)))}
        />
      }
    >
      {dialog}
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t('admin:settings.urgent.title')}</legend>
        {REPORT_REASONS.map((reason) => {
          const id = `urgent-${reason}`;
          const locked = reason === ALWAYS_URGENT;
          return (
            <div key={reason} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={id}
                checked={locked || chosen.has(reason)}
                disabled={locked}
                onCheckedChange={(on) => toggle(reason, on === true)}
              />
              <Label htmlFor={id}>{t(`moderation:reasons.${reason}.label`)}</Label>
            </div>
          );
        })}
      </fieldset>
    </SettingCard>
  );
}

export function ScamLinkCard({ value }: { value: string | null }) {
  const { t } = useTranslation('admin');
  const id = useId();
  const [link, setLink] = useState(value ?? '');
  const { save, busy, problems, failure, dialog } = useSaveSetting('support.scamGuidanceUrl');
  return (
    <SettingCard
      title={t('settings.scam.title')}
      hint={t('settings.scam.hint')}
      problems={problems}
      failure={failure}
      footer={<SaveButton busy={busy} onClick={() => void save(link.trim() || null)} />}
    >
      {dialog}
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{t('settings.scam.label')}</Label>
        <Input
          id={id}
          type="url"
          inputMode="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          aria-invalid={problems.length > 0}
        />
      </div>
    </SettingCard>
  );
}

export { SaveButton };
